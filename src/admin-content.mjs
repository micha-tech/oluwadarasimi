import { levels } from './content.mjs';
import { upload } from './files.mjs';
import { area, button, check, e, entryDetail, field, labels, link, sectionData, sections, select, slug } from './views.mjs';
import { choice, fail, form, html, lagosInput, redirect, timestamp, value } from './http.mjs';
import { now } from './security.mjs';

const statuses = ['draft','published'];
const names = ['title','excerpt','body','category','author','image_alt','link','seo_title','seo_description'];
const limits = {title:180,excerpt:500,body:48000,image:1500,link:1500,seo_description:320};
export function imageInput(data) {
  const image = value(data,'image',1500);
  if (image && !link(image)) fail(422,'Enter an HTTP, HTTPS, or local image URL.');
  return image;
}
export function assetQuery(store,id) {
  const asset = store.get('SELECT * FROM assets WHERE id=?',id);
  if (!asset) fail(422,'The selected file is unavailable.');
  return asset;
}
export async function adminContent(ctx, ui, segments) {
  const [module,id,action] = segments;
  const {store,method,user} = ctx;
  const base = '/admin/' + module;
  if (module === 'website') {
    const key = id || 'hero';
    if (!Object.hasOwn(sections,key)) fail(404,'This section could not be found.');
    if (method === 'POST') {
      const data = await form(ctx);
      const title = value(data,'title',500,true);
      const body = value(data,'body',18000,true);
      const image = imageInput(data);
      if (image.startsWith('/files/')) fail(422,'Use a public cover URL for website images.');
      store.transaction(() => {
        store.run(`INSERT INTO page_sections(key,title,body,image) VALUES (?,?,?,?)
          ON CONFLICT(key) DO UPDATE SET title=excluded.title,body=excluded.body,image=excluded.image`,key,title,body,image);
        store.audit(user.id,'edit section',key);
      });
      redirect(ctx,base + '/' + key);
    } else {
      const item = sectionData(store,key);
      const label = key[0].toUpperCase() + key.slice(1);
      ui.page('Website content',`<nav class="subnav" aria-label="Website sections">${Object.keys(sections).map(name =>
        button(name[0].toUpperCase() + name.slice(1),base + '/' + name)).join('')}</nav><h2>${label}</h2>` +
        ui.post(base + '/' + key,area('Title','title',item.title,true) + area('Copy','body',item.body,true) +
          field('Public image URL','image',item.image),'Save section'));
    }
    return;
  }
  if (module === 'uploads') {
    if (method === 'POST') {
      const id = await upload(ctx);
      redirect(ctx,base + '?uploaded=' + encodeURIComponent(id));
    } else {
      const data = ui.list('assets','original_name || \' \' || id');
      const uploaded = ctx.url.searchParams.get('uploaded');
      ui.page('Uploads', (uploaded ? `<p class="notice" role="status">Upload saved. File ID ${e(uploaded)}</p>` : '') +
        ui.post(base,field('File (up to 32 MiB)','file','',{type:'file',required:true,attrs:'accept=".pdf,.doc,.docx,.mp3,.wav,.mp4,.jpg,.jpeg,.png,.webp"'}) +
          check('Publish this image as a public cover','public_image'),
          'Upload file','enctype="multipart/form-data"') +
        ui.search(base) + ui.table(['File','Format','Size','ID or public URL'], data.map(item => [`<a href="/admin/assets/${item.id}">${e(item.original_name)}</a>`,e(item.mime),e(item.size),
          item.public_image ? '<code>/covers/' + item.id + '</code>' : e(item.id)])) + ui.paging());
    }
    return;
  }
  const existing = id && id !== 'new' ? store.get('SELECT entries.*,c.name AS category FROM entries LEFT JOIN content_categories c ON c.id=entries.category_id WHERE entries.kind=? AND entries.id=?',module,id) : null;
  if (id && id !== 'new' && !existing) fail(404,'This entry could not be found.');
  const item = existing || {};
  if (action === 'preview' && existing && method === 'GET') {
    const asset = item.asset_id ? assetQuery(store,item.asset_id) : null;
    html(ctx,entryDetail(ctx,{...item,mime:asset?.mime},[],base,true),{title:item.title,privatePage:true});
    return;
  }
  if (method === 'POST') {
    const data = await form(ctx);
    if (!id) fail(400,'Choose an entry first.');
    if (action === 'delete') {
      if (!existing || data.get('confirm') !== '1') fail(422,'Confirm entry deletion.');
      store.transaction(() => {
        store.run('DELETE FROM entries WHERE id=?',existing.id);
        store.audit(user.id,'delete ' + module,existing.id);
      });
      return redirect(ctx,base);
    }
    const mapped = Object.fromEntries(names.map(name => [name,value(data,name,limits[name] || 180,name === 'title')]));
    const image = imageInput(data);
    if (mapped.link && !link(mapped.link)) fail(422,'Enter a valid HTTP, HTTPS, or local source URL.');
    const key = slug(value(data,'slug',130) || mapped.title);
    if (!key) fail(422,'Provide a URL slug using letters or numbers.');
    const duplicate = store.get('SELECT id FROM entries WHERE kind=? AND slug=? AND id!=?',module,key,existing?.id || 0);
    if (duplicate) fail(409,'An entry already uses that URL slug.');
    const access = choice(data,'access',levels);
    if (!['journal','resources','media'].includes(module) && !['member','admin'].includes(access)) fail(422,'Circle collections require member or administrator access.');
    const assetId = value(data,'asset',38) || null;
    if (assetId && assetQuery(store,assetId).public_image && access !== 'public') {
      fail(422,'Upload a private copy before attaching this publicly available image to protected content.');
    }
    const published = timestamp(data,'published_at') || existing?.published_at || now();
    const status = choice(data,'status',statuses);
    const tags = value(data,'tags',1024).split(',').map(tag => tag.trim()).filter(Boolean).slice(0,25);
    const entryId = store.transaction(() => {
      let categoryId = null;
      if (mapped.category) {
        store.run('INSERT OR IGNORE INTO content_categories(kind,name) VALUES (?,?)',module,mapped.category);
        categoryId = store.get('SELECT id FROM content_categories WHERE kind=? AND name=?',module,mapped.category).id;
      }
      const args = [key,mapped.title,mapped.excerpt,mapped.body,categoryId,mapped.author,image,mapped.image_alt,mapped.link,assetId,
        status,access,data.get('featured') === '1' ? 1 : 0,published,mapped.seo_title,mapped.seo_description];
      const columns = ['slug','title','excerpt','body','category_id','author','image','image_alt','link','asset_id','status','access','featured','published_at','seo_title','seo_description'];
      const result = existing ? store.run(`UPDATE entries SET ${columns.map(column => column + '=?').join(',')} WHERE id=?`,...args,existing.id) :
        store.run(`INSERT INTO entries(kind,${columns.join(',')}) VALUES (?,${columns.map(() => '?').join(',')})`,module,...args);
      const entryId = existing?.id || Number(result.lastInsertRowid);
      store.run('DELETE FROM entry_tags WHERE entry_id=?',entryId);
      for (const tag of tags) {
        store.run('INSERT OR IGNORE INTO tags VALUES (?)',tag);
        store.run('INSERT OR IGNORE INTO entry_tags VALUES (?,?)',entryId,tag);
      }
      store.audit(user.id,(existing ? 'update ' : 'create ') + module,entryId);
      return entryId;
    });
    return redirect(ctx,base + '/' + entryId);
  }
  if (!id) {
    const data = ui.list('entries',"title || ' ' || coalesce(c.name,'')",'entries.kind=?',[module],'entries.*',
      'LEFT JOIN content_categories c ON c.id=entries.category_id');
    ui.page(labels[module],button('New entry',base + '/new','primary') + ui.search(base) +
      ui.table(['Title','Access','Status'],data.map(row => [
        `<a href="${base}/${row.id}">${e(row.title)}</a>`,e(row.access),e(row.status)])) + ui.paging());
    return;
  }
  const editor = base + '/' + id;
  const customAccess = ['teachings','sessions','announcements'].includes(module) ? ['member','admin'] : levels;
  const tags = existing ? store.all('SELECT tag FROM entry_tags WHERE entry_id=? ORDER BY tag',existing.id).map(tag => tag.tag).join(', ') : '';
  const inputs = field('Title','title',item.title,{required:true}) + field('URL slug','slug',item.slug) +
    area('Summary','excerpt',item.excerpt) + area('Body','body',item.body) +
    '<p class="article-meta">Use blank lines for paragraphs, ## for headings, &gt; for quotations and - for list items.</p><div class="form-grid">' +
    field('Category','category',item.category) + field('Tags, separated by commas','tags',tags) + field('Author','author',item.author) +
    field('Cover image URL','image',item.image) + field('Cover image description','image_alt',item.image_alt) + field('External or embed URL','link',item.link) + field('Uploaded file ID','asset',item.asset_id) +
    select('Access','access',customAccess,item.access) + select('Publication status','status',statuses,item.status) +
    field('Publish date and time (WAT)','published_at',lagosInput(item.published_at),{type:'datetime-local'}) +
    field('SEO title','seo_title',item.seo_title) + field('SEO description','seo_description',item.seo_description) +
    '</div>' + check('Feature on the homepage','featured',Boolean(item.featured));
  ui.page(existing ? 'Edit entry' : 'New entry',button('Back to collection',base,'outline') + ' ' +
    (existing ? button('Preview',editor + '/preview','outline') : '') + '<br><br>' +
    ui.post(editor,inputs,'Save entry') +
    (existing ? '<details><summary>Delete entry</summary>' + ui.post(editor + '/delete',check('I confirm permanent deletion','confirm',false,true),'Delete permanently') + '</details>' : ''));
}
