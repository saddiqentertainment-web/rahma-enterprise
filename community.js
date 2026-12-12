const el = id => document.getElementById(id);
const status = el('community-status'), wrap = el('community');
const form = el('profile-form'), postForm = el('post-form'), posts = el('posts');
const node = (tag,text='',className='') => {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
};
function photo(value,name,large=false) {
  const cls = 'avatar' + (large ? ' photo-large' : '');
  if (typeof value === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 65000) {
    const img = node('img','',cls);
    img.src = value; img.alt = name ? name + ' profile picture' : 'Profile picture'; return img;
  }
  return node('span', (name || 'R').trim().slice(0,1).toUpperCase() || 'R', cls);
}
const safePhoto = async file => {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5*1024*1024) throw Error('Choose a JPEG, PNG or WebP image under 5 MB.');
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const square = Math.min(bitmap.width,bitmap.height);
  ctx.fillStyle = '#e7f3eb'; ctx.fillRect(0,0,192,192);
  ctx.drawImage(bitmap,(bitmap.width-square)/2,(bitmap.height-square)/2,square,square,0,0,192,192);
  bitmap.close();
  let uri = canvas.toDataURL('image/jpeg',.82);
  if (uri.length > 65000) uri = canvas.toDataURL('image/jpeg',.55);
  if (uri.length > 65000) throw Error('The selected photo could not be resized. Try a smaller image.');
  return uri;
};
const button = (text,handler) => {
  const b = node('button',text); b.type = 'button'; b.onclick = handler; return b;
};
const formatDate = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Freetown'});
let version = 0, profilePicture = '', currentProfile = null;
async function start() {
  const response = await fetch('./account-config.json',{cache:'no-store'});
  if (!response.ok) throw Error('Configuration unavailable.');
  const config = await response.json();
  if (!config.firebase?.apiKey || !config.firebase?.projectId || config.communityEnabled !== true) {
    status.textContent = 'Community is awaiting database setup. The print shop remains available.';
    return;
  }
  const origin = 'https://www.gstatic.com/firebasejs/11.10.0/firebase-';
  const [core,a,f] = await Promise.all(['app','auth','firestore'].map(name => import(origin+name+'.js')));
  const app = core.initializeApp(config.firebase), auth = a.getAuth(app), db = f.getFirestore(app);
  a.onAuthStateChanged(auth, async user => {
    const active = ++version;
    const live = () => active === version && auth.currentUser?.uid === user?.uid;
    wrap.hidden = true;
    posts.replaceChildren();
    currentProfile = null;
    form.reset();
    profilePicture = '';
    el('avatar-preview').replaceChildren();
    el('profile-status').textContent = '';
    el('post-status').textContent = '';
    el('community-signin').hidden = Boolean(user);
    if (!user) { status.textContent = 'Sign in to view and join the Rahma Community.'; return; }
    status.textContent = 'Loading your profile and community…';
    const profileRef = uid => f.doc(db,'communityProfiles',uid);
    const postRef = id => f.doc(db,'communityPosts',id);
    const localProfiles = new Map();
    const readProfile = uid => {
      if (!localProfiles.has(uid)) localProfiles.set(uid,f.getDocFromServer(profileRef(uid)).then(doc => doc.exists() ? doc.data() : null).catch(() => null));
      return localProfiles.get(uid);
    };
    let result;
    try { result = await a.getIdTokenResult(user,true); }
    catch { if (live()) status.textContent = 'Could not verify your session. Sign in again.'; return; }
    let admin = result.claims.admin === true;
    if (!admin) {
      try { admin = (await f.getDocFromServer(f.doc(db,'adminRoles',user.uid))).exists(); } catch {}
    }
    if (!live()) return;
    currentProfile = await readProfile(user.uid);
    form.querySelector('[type=submit]').disabled = false;
    postForm.querySelector('[type=submit]').disabled = false;
    if (!live()) return;
    form.elements.name.value = currentProfile?.displayName || user.displayName || '';
    form.elements.handle.value = currentProfile?.handle || '';
    profilePicture = currentProfile?.avatar || '';
    const preview = () => el('avatar-preview').replaceChildren(photo(profilePicture,form.elements.name.value,true));
    preview();
    el('moderation-note').hidden = !admin;
    el('signout').onclick = () => a.signOut(auth).catch(() => { status.textContent = 'Could not sign out.'; });
    form.elements.photo.onchange = async () => {
      const file = form.elements.photo.files?.[0];
      if (!file) return;
      try { const value = await safePhoto(file); if (!live()) return; profilePicture = value; preview(); el('profile-status').textContent = 'Picture ready. Save to publish it.'; }
      catch (error) { if (live()) el('profile-status').textContent = error.message; }
    };
    el('remove-photo').onclick = () => { profilePicture = ''; form.elements.photo.value = ''; preview(); };
    form.onsubmit = async event => {
      event.preventDefault();
      const p = {displayName:form.elements.name.value.trim(),handle:form.elements.handle.value.trim(),avatar:profilePicture};
      if (!p.displayName || p.displayName.length > 80 || !/^[a-z0-9_]{3,24}$/.test(p.handle)) { el('profile-status').textContent = 'Enter a display name and a valid handle.'; return; }
      const submit = form.querySelector('[type=submit]'); submit.disabled = true;
      try {
        await f.setDoc(profileRef(user.uid),{...p,updatedAt:f.serverTimestamp()});
        if (!live()) return;
        currentProfile = p; localProfiles.set(user.uid,Promise.resolve(p));
        el('profile-status').textContent = 'Your public profile has been saved.'; await loadFeed(true);
      } catch { if (live()) el('profile-status').textContent = 'Profile could not be saved. Please try again.'; }
      finally { if (live()) submit.disabled = false; }
    };
    postForm.onsubmit = async event => {
      event.preventDefault();
      const body = postForm.elements.body.value.trim();
      if (!currentProfile) { el('post-status').textContent = 'Save your public profile before posting.'; return; }
      if (!body || body.length > 2000) return;
      const submit = postForm.querySelector('[type=submit]'); submit.disabled = true;
      try {
        await f.addDoc(f.collection(db,'communityPosts'),{authorId:user.uid,body,createdAt:f.serverTimestamp(),removed:false});
        if (!live()) return;
        postForm.reset(); el('post-status').textContent = 'Post published.'; await loadFeed(true);
      } catch { if (live()) el('post-status').textContent = 'Post could not be published. Please try again.'; }
      finally { if (live()) submit.disabled = false; }
    };
    async function author(data) {
      const profile = await readProfile(data.authorId);
      const box = node('div','','author'), name = profile?.displayName || 'Community member';
      const info = node('div');
      info.append(node('b',name),node('small', [profile?.handle ? '@'+profile.handle : '',data.createdAt?.toDate ? formatDate.format(data.createdAt.toDate()) : ''].filter(Boolean).join(' · ')));
      box.append(photo(profile?.avatar,name),info); return box;
    }
    const remove = async (ref,output) => {
      try { await f.updateDoc(ref,{body:'',removed:true}); if (live()) output.remove(); }
      catch { if (live()) status.textContent = 'Could not remove the item.'; }
    };
    async function renderPost(snapshot) {
      const data = snapshot.data(); if (data.removed) return null;
      const entry = node('article','','entry');
      entry.id = 'post-'+snapshot.id;
      const ref = postRef(snapshot.id), likes = f.collection(ref,'likes'), mine = f.doc(likes,user.uid), comments = f.collection(ref,'comments');
      entry.append(await author(data),node('p',data.body,'post-body'));
      const actions = node('div','','post-actions'); entry.append(actions);
      const feedback = node('p','','section-status'); feedback.setAttribute('role','status');
      let liked = false;
      const like = button('Like', async () => {
        like.disabled = true;
        try { if (liked) await f.deleteDoc(mine); else await f.setDoc(mine,{createdAt:f.serverTimestamp()}); await refreshLikes(); }
        catch { feedback.textContent = 'Could not update your like.'; }
        finally { like.disabled = false; }
      });
      async function refreshLikes() {
        const [own,count] = await Promise.all([f.getDocFromServer(mine),f.getCountFromServer(likes)]);
        liked = own.exists(); like.textContent = (liked ? 'Liked' : 'Like') + ' · ' + count.data().count;
        like.setAttribute('aria-pressed',String(liked));
      }
      like.disabled = true;
      refreshLikes().then(() => { like.disabled=false; }).catch(() => { like.disabled=true; like.textContent='Likes unavailable'; });
      const commentBox = node('div','','comment-list'); commentBox.hidden = true;
      const commentRows = node('div'), commentMore = button('More comments',()=>loadComments(false)); commentMore.hidden = true;
      const commentForm = node('form'), label = node('label','Write a comment'), input = node('textarea');
      input.rows=2; input.maxLength=600; input.required=true; label.append(input);
      const submit = node('button','Comment','button'); submit.type='submit';
      commentForm.append(label,submit);
      commentBox.append(commentRows,commentMore,commentForm);
      let commentCursor=null, loadingComments=false;
      async function loadComments(reset) {
        if(loadingComments) return;
        loadingComments=true; commentMore.disabled=true;
        try {
          if (reset) { commentCursor=null; commentRows.replaceChildren(); }
          const constraints=[f.orderBy('createdAt','desc')];
          if(commentCursor) constraints.push(f.startAfter(commentCursor));
          constraints.push(f.limit(21));
          const result=await f.getDocsFromServer(f.query(comments,...constraints));
          const docs=result.docs.slice(0,20);
          for(const c of docs) {
            const value=c.data(); if(value.removed) continue;
            const item=node('div','','comment'); item.append(await author(value),node('p',value.body,'comment-body'));
            if(admin || value.authorId===user.uid) item.append(button('Remove comment',()=>{if(confirm('Remove this comment?'))remove(c.ref,item);}));
            if(live()) commentRows.append(item);
          }
          if(docs.length) commentCursor=docs.at(-1);
          commentMore.hidden=result.size<=20;
        } catch { feedback.textContent='Comments could not be loaded.'; }
        finally {loadingComments=false;commentMore.disabled=false;}
      }
      commentForm.onsubmit=async event=>{
        event.preventDefault(); const body=input.value.trim();
        if(!currentProfile){feedback.textContent='Save your public profile before commenting.';return;}
        if(!body || body.length>600)return; submit.disabled=true;
        try {await f.addDoc(comments,{authorId:user.uid,body,createdAt:f.serverTimestamp(),removed:false});input.value='';await loadComments(true);}
        catch {feedback.textContent='Comment could not be published.';}finally{submit.disabled=false;}
      };
      const comment=button('Comments',()=>{commentBox.hidden=!commentBox.hidden;if(!commentBox.hidden)loadComments(true);});
      const share=button('Share',async()=>{
        const url=new URL('./community.html',location.href);url.searchParams.set('post',snapshot.id);
        try {if(navigator.share)await navigator.share({title:'Rahma Community',url:url.href});else{await navigator.clipboard.writeText(url.href);feedback.textContent='Post link copied. Members can sign in to view it.';}}
        catch(error){if(error.name!=='AbortError')feedback.textContent='Copy this post link: '+url.href;}
      });
      actions.append(like,comment,share);
      if(admin || data.authorId===user.uid) actions.append(button('Remove post',()=>{if(confirm('Remove this post?'))remove(ref,entry);}));
      entry.append(feedback,commentBox);return entry;
    }
    let cursor=null,loading=false;
    async function loadFeed(reset) {
      if(loading || !live()) return;
      loading=true; el('more').disabled=true;
      try{
        if(reset){cursor=null;posts.replaceChildren();localProfiles.clear();localProfiles.set(user.uid,Promise.resolve(currentProfile));}
        const constraints=[f.orderBy('createdAt','desc')];if(cursor)constraints.push(f.startAfter(cursor));constraints.push(f.limit(26));
        const result=await f.getDocsFromServer(f.query(f.collection(db,'communityPosts'),...constraints));
        const docs=result.docs.slice(0,25);
        const deep=new URLSearchParams(location.search).get('post');
        if(reset && /^[a-zA-Z0-9]{20}$/.test(deep||'') && !docs.some(d=>d.id===deep)){
          const shared=await f.getDocFromServer(postRef(deep)); if(shared.exists()){const item=await renderPost(shared);if(item && live())posts.append(item);}
        }
        for(const doc of docs){if(document.getElementById('post-'+doc.id))continue;const item=await renderPost(doc);if(item&&live())posts.append(item);}
        if(!live())return;
        if(docs.length)cursor=docs.at(-1);
        el('more').hidden=result.size<=25;
        if(!posts.children.length)posts.append(node('p','No posts to show yet. Start the conversation.','panel'));
        status.textContent='Signed in to Rahma Community.';
        if(reset && deep)document.getElementById('post-'+deep)?.scrollIntoView({block:'center'});
      }catch{if(live())status.textContent='Community posts could not be loaded. Please try again.';}
      finally{loading=false;if(live())el('more').disabled=false;}
    }
    el('refresh').onclick=()=>loadFeed(true);
    el('more').onclick=()=>loadFeed(false);
    wrap.hidden=false;
    await loadFeed(true);
  },()=>{status.textContent='Could not check sign-in.';});
}
start().catch(()=>{status.textContent='Community could not be initialized.';});
