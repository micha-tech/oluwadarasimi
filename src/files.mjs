import { extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { allowed, canAccess } from './security.mjs';
import { bytes, csrf, fail } from './http.mjs';
import { visible } from './content.mjs';

const signature = (data, offset, value) => data.subarray(offset,offset + value.length).equals(Buffer.from(value));
const hex = (data, offset, value) => data.subarray(offset,offset + value.length / 2).equals(Buffer.from(value,'hex'));
const types = {
  '.pdf':['application/pdf',d => signature(d,0,'%PDF-')],
  '.doc':['application/msword',d => hex(d,0,'d0cf11e0a1b11ae1')],
  '.docx':['application/vnd.openxmlformats-officedocument.wordprocessingml.document',d =>
    hex(d,0,'504b0304') && d.includes(Buffer.from('[Content_Types].xml')) && d.includes(Buffer.from('word/document.xml'))],
  '.mp3':['audio/mpeg',d => signature(d,0,'ID3') || (d[0] === 255 && (d[1] & 224) === 224)],
  '.wav':['audio/wav',d => signature(d,0,'RIFF') && signature(d,8,'WAVE')],
  '.mp4':['video/mp4',d => signature(d,4,'ftyp')],
  '.jpg':['image/jpeg',d => hex(d,0,'ffd8ff')], '.jpeg':['image/jpeg',d => hex(d,0,'ffd8ff')],
  '.png':['image/png',d => hex(d,0,'89504e470d0a1a0a')],
  '.webp':['image/webp',d => signature(d,0,'RIFF') && signature(d,8,'WEBP')]
};
const maxSize = 32 * 1024 * 1024;
export async function upload(ctx) {
  const type = ctx.req.headers['content-type'] || '';
  const boundary = type.match(/^multipart\/form-data;\s*boundary=(?:"([^"]+)"|([\w'+,./:=?()-]+))$/i);
  if (!boundary) fail(415,'Choose a file to upload.');
  const delimiter = Buffer.from('--' + (boundary[1] || boundary[2]));
  const body = await bytes(ctx.req,maxSize + 16384);
  const parts = Object.create(null);
  let start = delimiter.length + 2;
  if (!body.subarray(0,delimiter.length).equals(delimiter)) fail(422,'The upload could not be read.');
  while (start < body.length) {
    const head = body.indexOf('\r\n\r\n',start);
    if (head < 0 || head - start > 4096) fail(422,'The upload could not be read.');
    const finish = body.indexOf(Buffer.concat([Buffer.from('\r\n'),delimiter]),head + 4);
    if (finish < 0) fail(422,'The upload could not be read.');
    const meta = body.subarray(start,head).toString('utf8');
    const match = meta.match(/Content-Disposition: form-data; name="(_csrf|file|public_image)"(?:; filename="([^"\r\n]*)")?/i);
    if (match) parts[match[1].toLowerCase()] = {name:match[2],value:body.subarray(head+4,finish)};
    const next = finish + 2 + delimiter.length;
    if (body.subarray(next,next+2).toString() === '--') break;
    start = next + 2;
  }
  csrf(ctx,parts._csrf?.value.toString());
  const file = parts.file;
  if (!file?.name || !file.value.length || file.value.length > maxSize) fail(422,'Select one file smaller than 32 MiB.');
  const original = file.name.split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f]/g,'').slice(-180);
  const format = types[extname(original.toLowerCase())];
  if (!format || !format[1](file.value)) fail(422,'The extension and file signature must match an accepted format.');
  const publicImage = parts.public_image?.value.toString() === '1';
  if (publicImage && !format[0].startsWith('image/')) fail(422,'Only image formats can be published as cover assets.');
  const id = randomUUID();

  const asset = {id,mime:format[0],size:file.value.length,public_image:Number(publicImage),backend:ctx.storage.backend};
  await ctx.storage.put(asset,file.value);
  try {
    ctx.store.transaction(() => {
      ctx.store.run('INSERT INTO assets(id,original_name,mime,size,owner_id,public_image,backend) VALUES (?,?,?,?,?,?,?)',
        id,original,asset.mime,asset.size,ctx.user.id,asset.public_image,asset.backend);
      ctx.store.audit(ctx.user.id,publicImage ? 'publish cover image' : 'upload file',id);
    });
  } catch (error) {
    await ctx.storage.remove(asset).catch(cause => console.error('Storage cleanup failed:',cause.name));
    throw error;
  }
  return id;
}
export async function fileRoute(ctx) {
  const match = ctx.url.pathname.match(/^\/(files|covers|admin\/assets)\/([0-9a-f-]{36})$/);
  if (!match || !['GET','HEAD'].includes(ctx.method)) return false;
  const [,route,id] = match;
  const asset = ctx.store.get('SELECT * FROM assets WHERE id=?',id);
  if (!asset) fail(404,'This file could not be found.');
  const admin = route === 'admin/assets';
  const cover = route === 'covers';
  if (cover && !asset.public_image) fail(404,'This image could not be found.');
  if (admin && !allowed(ctx.user,'content')) fail(404,'This file could not be found.');
  const accesses = ctx.store.all(`SELECT access FROM entries WHERE asset_id=? AND ${visible}`,id)
    .filter(row => canAccess(row.access,ctx.user,ctx.membership));
  if (!admin && !cover && !accesses.length) fail(404,'This file could not be found.');
  const inline = /^(audio|video|image)\//.test(asset.mime) && ctx.url.searchParams.get('download') !== '1';
  const headers = {'Content-Type':asset.mime,'Accept-Ranges':'bytes',
    'Content-Disposition':(inline ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(asset.original_name).replace(/['()*]/g,char => '%' + char.charCodeAt(0).toString(16)),
    'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'};
  let start = 0;
  let end = asset.size - 1;
  let status = 200;
  const range = ctx.req.headers.range;
  if (range) {
    const parsed = range.match(/^bytes=(\d*)-(\d*)$/);
    if (parsed) {
      if (parsed[1]) {
        start = Number(parsed[1]);
        if (parsed[2]) end = Math.min(end,Number(parsed[2]));
      } else start = Math.max(0,asset.size-Number(parsed[2]));
    }
    if (!parsed || start >= asset.size || start > end) {
      ctx.res.writeHead(416,{'Content-Range':`bytes */${asset.size}`});
      ctx.res.end();
      return true;
    }
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${asset.size}`;
  }
  const file = await ctx.storage.read(asset,{start,end,head:ctx.method === 'HEAD'});
  if (!file) fail(404,'This file could not be found.');
  if (!admin && !cover && !range && ctx.method === 'GET') ctx.store.metric('resource file requests');
  ctx.res.writeHead(status,{...headers,'Content-Length':end-start+1});
  if (ctx.method === 'HEAD') ctx.res.end();
  else {
    ctx.res.on('close',() => file.body.destroy());
    file.body.on('error',() => ctx.res.destroy()).pipe(ctx.res);
  }
  return true;
}
