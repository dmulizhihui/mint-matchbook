import {compare, classifyAccount, shareURL, safeSource, isPublicKey} from './model.mjs';
const $ = id => document.getElementById(id);
const STORAGE = 'mint-matchbook:checks:v1';
let data, current, counter = 0;
const copyText = async text => navigator.clipboard.writeText(text);
const dateLabel = value => new Date(value).toLocaleString('en-GB',{timeZone:'UTC',timeZoneName:'short',hour12:false});
function node(tag,text,cls) { const e=document.createElement(tag); if(text!==undefined)e.textContent=text; if(cls)e.className=cls; return e; }
function button(text,handler) { const b=node('button',text);b.type='button';b.addEventListener('click',handler);return b; }
function source(url,label) { const u=safeSource(url); if (!u) return node('span',label); const a=node('a',label);a.href=u;a.target='_blank';a.rel='noopener noreferrer';return a; }
function getSaved(){try {const a=JSON.parse(localStorage.getItem(STORAGE)||'[]');return Array.isArray(a)?a.filter(x=>typeof x?.expect==='string'&&isPublicKey(x?.mint)).slice(0,50):[];}catch{return [];}}
function writeSaved(items){try{localStorage.setItem(STORAGE,JSON.stringify(items));return true;}catch{return false;}}
function savedList(){
  const items=getSaved();$('count').textContent=String(items.length);const list=$('saved-list');list.replaceChildren();
  if (!items.length){list.append(node('p','Save a report to revisit an address on this device.'));return;}
  for(const rec of items){const token=data.tokens.find(t=>t.coinId===rec.expect);if(!token)continue;
    const row=node('div',undefined,'save-row');const open=button(token.name+' · '+rec.mint.slice(0,6)+'…'+rec.mint.slice(-5),()=>{setInput(rec.expect,rec.mint);$('report').scrollIntoView({block:'center'});});
    const remove=button('Remove',()=>{writeSaved(getSaved().filter(x=>x.expect!==rec.expect||x.mint!==rec.mint));savedList();});row.append(open,remove);list.append(row);}
}
const labels={
  match:['Address matches','The pasted address matches the Solana contract recorded for your selected asset.'],
  different:['Different mint','This address belongs to another asset in the catalogue. Compare its issuer or bridge before using it.'],
  program:['Program, not a token mint','This is the executable Solana System Program. It cannot identify a token balance.'],
  unlisted:['Outside this catalogue','The address is a valid public-key format. You can check its on-chain account type, but this catalogue does not establish its issuer.'],
  invalid:['Invalid Solana address','Paste a full Base58 public key decoding to exactly 32 bytes. Solana addresses are case-sensitive.']
};
function setInput(id,mint){$('expected').value=id;$('address').value=mint;render();}
function render(){
  const r=compare(data,$('expected').value,$('address').value);current=r;counter++;
  const report=$('report');report.className='panel report '+r.status;report.replaceChildren();
  const top=node('div',undefined,'row');top.append(node('span','IDENTITY REPORT','eyebrow'),node('span',r.status==='match'?'Exact match':r.status==='different'?'Address mismatch':'Address check','badge'));
  report.append(top,node('h2',labels[r.status][0]),node('p',labels[r.status][1]));
  const ref=(label,value)=>{const box=node('div',undefined,'reference');box.append(node('small',label),node('code',value));report.append(box);};
  ref('Expected · '+r.expected.name,r.expected.mint);
  if(r.status!=='match'&&r.mint)ref('Pasted'+(r.found?' · '+r.found.name:''),r.mint);
  if(r.status==='invalid')return;
  const list=node('ul',undefined,'sources');
  const add=(label,...content)=>{const item=node('li');item.append(node('strong',label),...content);list.append(item);};
  if(r.found){
    add('CoinGecko record',source(r.found.coingeckoUrl,r.found.name+' ↗'));
    if(r.found.issuerUrl && r.found.issuerMint===r.mint) add('Independent record',source(r.found.issuerUrl,r.found.issuerName+' · same mint ↗'));
    else add('Independent record','No exact issuer address retained for this entry.');
  } else {add('Expected asset',source(r.expected.coingeckoUrl,r.expected.name+' on CoinGecko ↗'));}
  const snap=r.found?.rpc||r.nonMint?.rpc;
  if(snap){add('Finalized snapshot',String(snap.type==='mint'?'Token mint':snap.type)+' · block slot '+String(snap.slot)+' · '+dateLabel(snap.checkedAt||data.asOf));}
  add('Explorer',source('https://explorer.solana.com/address/'+r.mint,'Open address on Solana Explorer ↗'));
  report.append(list);
  const actions=node('div',undefined,'actions');const status=node('p','','live');status.setAttribute('role','status');
  const rev=counter;const note=t=>{if(rev===counter)status.textContent=t;};
  actions.append(button('Save check',()=>{const items=getSaved();if(items.some(x=>x.expect===r.expected.coinId&&x.mint===r.mint)){note('Already saved on this browser.');return;}const ok=writeSaved([{expect:r.expected.coinId,mint:r.mint},...items].slice(0,50));savedList();note(ok?'Saved on this browser.':'Local storage is unavailable.');}),
    button('Copy share link',async()=>{const link=shareURL(location.href,r);try{await copyText(link);note('Share link copied.');}catch{note(link);}}));
  const live=button('Refresh chain record',async()=>{live.disabled=true;note('Checking public Solana RPC at finalized commitment…');try{
    const res=await fetch('https://api.mainnet-beta.solana.com',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getAccountInfo',params:[r.mint,{encoding:'jsonParsed',commitment:'finalized'}]}),signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error('HTTP '+res.status);const body=await res.json();if(body.error||!body.result?.context?.slot||!Object.hasOwn(body.result,'value'))throw Error('RPC response unavailable');
    note('Live blockchain read · '+classifyAccount(body.result.value)+' · block slot '+body.result.context.slot+'.');
  }catch{note('The public RPC could not be reached. The dated evidence above is still available.');}finally{live.disabled=false;}});
  actions.append(live);report.append(actions,status);
}
async function init(){
  const response=await fetch('./catalogue.json',{cache:'no-cache'});if(!response.ok)throw Error('Catalogue not available');data=await response.json();
  const select=$('expected');select.replaceChildren();for(const t of data.tokens){const opt=node('option',t.name+' ('+t.symbol+')');opt.value=t.coinId;select.append(opt);}
  const native=data.tokens.find(t=>t.coinId==='usd-coin'),bridge=data.tokens.find(t=>t.coinId==='usd-coin-wormhole-from-ethereum');
  if(!native||!bridge)throw Error('Required references unavailable');
  $('asof').textContent=data.tokens.length+' documented assets · source snapshot '+dateLabel(data.asOf);
  $('check').addEventListener('submit',ev=>{ev.preventDefault();render();});
  $('expected').addEventListener('change',()=>{if($('address').value.trim()) render();});
  for(const b of document.querySelectorAll('[data-example]'))b.addEventListener('click',()=>{const m=b.dataset.example==='native'?native.mint:b.dataset.example==='bridge'?bridge.mint:data.nonMintExample.address;setInput(native.coinId,m);});
  const query=new URLSearchParams(location.search);
  if(query.has('mint')||query.has('expect')){
    if(query.has('mint')&&data.tokens.some(t=>t.coinId===query.get('expect')))setInput(query.get('expect'),query.get('mint').slice(0,160));
    else {
      select.value=native.coinId;$('address').value=(query.get('mint')||'').slice(0,160);
      $('report').replaceChildren(node('h2','Incomplete share link'),node('p','Choose the expected reference and enter the full mint, then compare the two.'));
    }
  }else setInput(native.coinId,native.mint);
  savedList();
}
init().catch(()=>{$('report').replaceChildren(node('h2','Catalogue unavailable'),node('p','Reload to fetch the documented reference records.'));$('compare').disabled=true;});

