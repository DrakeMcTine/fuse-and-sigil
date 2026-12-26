
const grid=document.getElementById('grid'),q=document.getElementById('q'),cat=document.getElementById('cat'),rar=document.getElementById('rar'),count=document.getElementById('count');
const names={};UPGRADES.forEach(u=>names[u.id]=u.name_en);
[...new Set(UPGRADES.map(u=>u.category))].sort().forEach(c=>cat.add(new Option(c,c)));
[...new Set(UPGRADES.map(u=>u.rarity))].sort().forEach(r=>rar.add(new Option(r,r)));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function render(){
 const term=q.value.toLowerCase().trim();
 const list=UPGRADES.filter(u=>{
  if(cat.value&&u.category!==cat.value)return false;
  if(rar.value&&u.rarity!==rar.value)return false;
  if(!term)return true;
  const hay=[u.name_en,u.id,u.category,u.rarity,u.description_en,u.stacking,(u.tags||[]).join(' '),(u.synergies||[]).map(s=>s+' '+(names[s]||'')).join(' ')].join(' ').toLowerCase();
  return term.split(/\s+/).every(w=>hay.includes(w));
 });
 count.textContent=list.length+' of '+UPGRADES.length+' entries';
 grid.innerHTML=list.map(u=>`<article class="card">
  <span class="badge">${esc(u.category)}</span><span class="badge r-${esc(u.rarity)}">${esc(u.rarity)}</span>
  <h3>${esc(u.name_en)}</h3><p>${esc(u.description_en)}</p>
  <p class="fx"><strong>Effects:</strong> <code>${esc(JSON.stringify(u.effects))}</code></p>
  <p class="fx"><strong>Stacking:</strong> ${esc(u.stacking||'')} (max ${esc(u.max_stacks)})</p>
  ${(u.synergies&&u.synergies.length)?`<p class="fx"><strong>Synergies:</strong> ${u.synergies.map(s=>esc(names[s]||s.replace(/_/g,' '))).join(', ')}</p>`:''}
  ${u.unlock_condition?`<p class="fx"><strong>Unlock:</strong> ${esc(u.unlock_condition)}</p>`:''}
  ${(u.tags&&u.tags.length)?`<p class="fx">${u.tags.map(t=>'#'+esc(t)).join(' ')}</p>`:''}
 </article>`).join('')||'<p class="muted">No upgrades match. Try clearing the search or filters.</p>';
}
[q,cat,rar].forEach(el=>el.addEventListener('input',render));render();
