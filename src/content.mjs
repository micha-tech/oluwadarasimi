import { canAccess } from './security.mjs';
import { memberGuard, memberPage } from './accounts.mjs';
import { collection, entryDetail, labels, sectionData } from './views.mjs';
import { fail, html } from './http.mjs';

export const publicKinds = ['journal','resources','media'];
export const entryKinds = [...publicKinds,'teachings','sessions','announcements'];
export const levels = ['public','registered','member','admin'];
export const visible = "entries.status='published' AND datetime(entries.published_at)<=datetime('now')";
const categoryJoin = 'LEFT JOIN content_categories c ON c.id=entries.category_id';
const query = `SELECT entries.*,assets.mime,coalesce(c.name,'') AS category FROM entries
  LEFT JOIN assets ON assets.id=entries.asset_id ${categoryJoin}`;
const memberKinds = {teachings:'teachings',library:'resources',sessions:'sessions',announcements:'announcements'};
export function featured(store,kind) {
  return store.all(`${query} WHERE ${visible} AND entries.kind=? AND access='public'
    ORDER BY featured DESC,datetime(published_at) DESC,entries.id DESC LIMIT 3`,kind);
}
export function entries(ctx,kind,inside = false) {
  const {store,user,membership} = ctx;
  const params = ctx.url.searchParams;
  const access = (inside ? levels : ['public','registered']).filter(level => canAccess(level,user,membership));
  const scope = `${visible} AND entries.kind=? AND access IN (${access.map(() => '?').join(',')})`;
  const criteria = [scope];
  const args = [kind,...access];
  const category = params.get('category') || '';
  const term = (params.get('q') || '').slice(0,120);
  const formats = {
    document: "(assets.mime='application/pdf' OR assets.mime LIKE '%word%' OR assets.mime LIKE '%officedocument%')",
    audio: "assets.mime LIKE 'audio/%'", video: "assets.mime LIKE 'video/%'",
    image: "assets.mime LIKE 'image/%'", link: "entries.link!=''"
  };
  if (term) {
    criteria.push('(instr(lower(title),lower(?)) OR instr(lower(excerpt),lower(?)) OR instr(lower(body),lower(?)) OR EXISTS(SELECT 1 FROM entry_tags WHERE entry_id=entries.id AND instr(lower(tag),lower(?))))');
    args.push(term,term,term,term);
  }
  if (category) { criteria.push('c.name=?'); args.push(category); }
  if (kind === 'resources' && Object.hasOwn(formats,params.get('type'))) criteria.push(formats[params.get('type')]);
  const page = Math.max(1,Math.min(10000,parseInt(params.get('page'),10) || 1));
  const rows = store.all(`${query} WHERE ${criteria.join(' AND ')} ORDER BY featured DESC,datetime(published_at) DESC,entries.id DESC LIMIT 10 OFFSET ?`,...args,(page-1)*9);
  const categories = store.all(`SELECT DISTINCT c.name AS category FROM entries ${categoryJoin} WHERE ${scope} AND c.name IS NOT NULL ORDER BY c.name`,kind,...access).map(row => row.category);
  return {items:rows.slice(0,9),page,more:rows.length > 9,categories};
}
export function entry(ctx, kind, slug, inside = false) {
  const item = ctx.store.get(`${query} WHERE entries.kind=? AND entries.slug=? AND ${visible}`,kind,slug);
  if (!item || !canAccess(item.access,ctx.user,ctx.membership) || (!inside && item.access === 'member')) fail(404,'This item could not be found.');
  item.tags = ctx.store.all('SELECT tag FROM entry_tags WHERE entry_id=? ORDER BY tag',item.id).map(row => row.tag);
  return item;
}
export function content(ctx) {
  const segments = ctx.url.pathname.split('/').slice(1);
  const [first, second, third] = segments;
  const inside = first === 'member';
  const kind = inside ? Object.hasOwn(memberKinds,second) && memberKinds[second] : publicKinds.includes(first) && first;
  if (ctx.method !== 'GET' || !kind || segments.length > (inside ? 3 : 2)) return false;
  if (inside && !memberGuard(ctx)) return true;
  const itemSlug = inside ? third : second;
  const base = inside ? '/member/' + second : '/' + kind;
  const title = inside && second === 'library' ? 'The Library' : labels[kind];
  if (!itemSlug) {
    const result = entries(ctx,kind,inside);
    if (inside) {
      memberPage(ctx,title,collection(ctx,kind,result,base,false));
    } else html(ctx,collection(ctx,kind,result),{title,description:sectionData(ctx.store,'hero').body});
  } else {
    const item = entry(ctx,kind,itemSlug,inside);
    const related = ctx.store.all(`${query} WHERE ${visible} AND entries.kind=? AND entries.id!=? AND coalesce(c.name,'')=? AND access='public'
      ORDER BY datetime(published_at) DESC LIMIT 3`,kind,item.id,item.category);
    ctx.store.metric(kind === 'journal' ? 'article views' : 'content views');
    const options = {title:item.seo_title || item.title,description:item.seo_description || item.excerpt,image:item.image,article:kind==='journal',privatePage:item.access!=='public'};
    if (inside) {
      memberPage(ctx,item.title,entryDetail(ctx,item,related,base,false,false));
    } else html(ctx,entryDetail(ctx,item,related),options);
  }
  return true;
}
