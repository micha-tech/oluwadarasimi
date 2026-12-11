import { memberGuard, memberPage } from './accounts.mjs';
import { area, button, date, e, empty, field, paragraphs, post, select } from './views.mjs';
import { fail, form, redirect, value } from './http.mjs';

const spaces = ['General','Faith','Leadership','Systems','Study notes'];
export async function community(ctx) {
  const path = ctx.url.pathname;
  const matched = path.match(/^\/member\/community(?:\/(\d+))?$/);
  if (!matched) return false;
  if (!memberGuard(ctx)) return true;
  const {method,store,user,csrf} = ctx;
  const id = matched[1];
  const topic = id && store.get('SELECT t.*,u.name,m.user_id AS member_id FROM topics t JOIN users u ON u.id=t.user_id LEFT JOIN memberships m ON m.user_id=u.id WHERE t.id=? AND hidden=0',id);
  if (id && !topic) fail(404,'This discussion could not be found.');
  const profile = store.get('SELECT participation FROM profiles WHERE user_id=?',user.id);
  const canWrite = profile?.participation !== 0;
  if (method === 'POST') {
    if (!canWrite) fail(403,'Discussion participation is disabled for this account.');
    const fields = await form(ctx);
    const body = value(fields,'body',6000,true);
    if (topic) {
      const added = store.run('INSERT INTO replies(topic_id,user_id,body) SELECT id,?,? FROM topics WHERE id=? AND hidden=0 AND locked=0',user.id,body,topic.id);
      if (!added.changes) fail(409,'This discussion is closed to replies.');
      redirect(ctx,path);
    } else {
      const title = value(fields,'title',180,true);
      const space = value(fields,'space');
      if (!spaces.includes(space)) fail(422,'Choose a discussion space.');
      const result = store.run('INSERT INTO topics(user_id,title,body,space) VALUES (?,?,?,?)',user.id,title,body,space);
      redirect(ctx,path + '/' + result.lastInsertRowid);
    }
    return true;
  }
  if (method !== 'GET') return false;
  if (topic) {
    const person = item => item.member_id ? `<a href="/member/profile/${item.user_id}">${e(item.name)}</a>` : e(item.name);
    const replies = store.all('SELECT r.*,u.name,m.user_id AS member_id FROM replies r JOIN users u ON u.id=r.user_id LEFT JOIN memberships m ON m.user_id=u.id WHERE r.topic_id=? AND r.hidden=0 ORDER BY r.id LIMIT 300',topic.id);
    memberPage(ctx,topic.title,`<p class="article-meta">${e(topic.space)} · ${person(topic)} · ${date(topic.created_at)}</p>` +
      paragraphs(topic.body) + '<h2>Replies</h2><div class="stack">' + (replies.length ? replies.map(reply =>
        `<article><p class="article-meta">${person(reply)} · ${date(reply.created_at)}</p>${paragraphs(reply.body)}</article>`).join('') : empty('No replies yet.')) + '</div>' +
      (topic.locked ? empty('This discussion is closed to replies.') : canWrite ? post(csrf,path,area('Your reply','body','',true),'Post reply') : ''));
  } else {
    const space = ctx.url.searchParams.get('space') || '';
    const topics = store.all('SELECT t.*,u.name FROM topics t JOIN users u ON u.id=t.user_id WHERE hidden=0 AND (?=\'\' OR space=?) ORDER BY t.id DESC LIMIT 100',space,space);
    memberPage(ctx,'The Community',`<div class="actions">${button('Announcements','/member/announcements','outline')}</div>
      <form class="filters" method="get">${select('Discussion space','space',[['','All spaces'],...spaces],space)}<button class="button outline">Filter</button></form>` +
      (topics.length ? `<div class="stack">${topics.map(item => `<article><h3><a href="${path}/${item.id}">${e(item.title)}</a></h3><p>${e(item.space)} · ${e(item.name)}</p></article>`).join('')}</div>` : empty('No discussions in this space.')) +
      (canWrite ? '<h2>Start a discussion</h2>' + post(csrf,path,field('Topic','title','',{required:true}) + select('Space','space',spaces) + area('Opening post','body','',true),'Publish topic') : ''));
  }
  return true;
}
