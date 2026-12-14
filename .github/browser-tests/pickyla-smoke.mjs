import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, webkit, devices } from 'playwright';

const base = new URL(process.env.PICKYLA_LIVE_URL || 'https://pickyla-coaching.xbalancedtech.top/');
const target = process.env.BROWSER_PROFILE || 'iphone-webkit';
const profiles = {
  'desktop-chromium': { engine: chromium, device: 'Desktop Chrome' },
  'android-chromium': { engine: chromium, device: 'Pixel 7' },
  'iphone-webkit': { engine: webkit, device: 'iPhone 13' },
};
const profile = profiles[target];
assert(profile, 'Unknown browser profile');
const artifact = path.resolve(process.env.ARTIFACT_DIR || 'browser-results');
await fs.mkdir(artifact, { recursive: true });
const browser = await profile.engine.launch({ headless: true });
const context = await browser.newContext({
  ...devices[profile.device],
  locale: 'en-PH', timezoneId: 'Asia/Manila', serviceWorkers: 'allow'
});
const page = await context.newPage();
page.setDefaultTimeout(30000);
const diagnostics = { profile: target, engine: browser.version(), url: base.origin, dnsMode: process.env.PICKYLA_DNS_MODE || 'unknown', checks: [], pageErrors: [], consoleErrors: [], failedRequests: [], responses: [] };
const mark = (name, extra={}) => { diagnostics.checks.push({ name, ...extra }); console.log('PASS: ' + name, JSON.stringify(extra)); };
const safeUrl = raw => { try { const u = new URL(raw); return u.origin + u.pathname; } catch { return ''; } };
page.on('pageerror', e => diagnostics.pageErrors.push(String(e.message).slice(0,300)));
page.on('console', m => { if(m.type()==='error' && diagnostics.consoleErrors.length<40) diagnostics.consoleErrors.push(m.text().slice(0,300)); });
page.on('requestfailed', r => { if(diagnostics.failedRequests.length<40) diagnostics.failedRequests.push({url:safeUrl(r.url()), error:r.failure()?.errorText}); });
page.on('response', r => {
 const u = new URL(r.url());
 if(u.origin===base.origin && (r.request().isNavigationRequest() || /\.js$/.test(u.pathname))){
   if(diagnostics.responses.length<100) diagnostics.responses.push({url:u.pathname,status:r.status(),fromServiceWorker:r.fromServiceWorker(),cache:r.headers()['cache-control']||null,age:r.headers()['age']||null});
 }
});

// Only open public pages and inspect the form. Never submit reservations, payment proofs,
// contact details or admin credentials. Existing live data is not mutated by this test.
const expected = [
 {name:'1-ON-1',price:'₱2,000',label:'PRIVATE COACHING',players:1},
 {name:'DUO',price:'₱3,000',label:'2 PLAYERS',players:2},
 {name:'TRIO',price:'₱4,000',label:'3 PLAYERS',players:3},
 {name:'GROUP TRAINING',price:'₱5,000',label:'4 PLAYERS PER GROUP',players:4},
];
const clean = v => String(v||'').replace(/\s+/g,' ').trim();
const grid = page.locator('#publicProgramGrid');
const cards = grid.locator('.public-program-card[data-program-id]');
async function verifyPromos(stage){
 await page.waitForFunction(() => document.querySelectorAll('#publicProgramGrid .public-program-card[data-program-id]').length >= 4, null, {timeout:60000});
 const actual = await cards.evaluateAll(nodes => nodes.map(n => ({
  name:n.querySelector('h3')?.textContent,
  price:n.querySelector('.program-public-price')?.textContent,
  label:n.querySelector('.pickyla-promo-format')?.textContent,
  symbols:n.querySelector('.pickyla-promo-card-symbol')?.textContent,
  text:n.innerText,
  button:!!n.querySelector('.program-interest')
 })));
 assert.equal(actual.length, expected.length, stage + ': unexpected active promo count');
 for(let i=0;i<expected.length;i++){
  const a=actual[i], e=expected[i];
  assert.equal(clean(a.name), e.name, stage + ': card order/title');
  assert.equal(clean(a.price), e.price, stage + ': ' + e.name + ' price');
  assert.equal(clean(a.label), e.label, stage + ': ' + e.name + ' label');
  assert.equal((a.symbols||'').split('♙').length-1,e.players,stage + ': ' + e.name + ' player icons');
  assert(!/undefined/i.test(a.text+' '+a.symbols),stage + ': undefined promo content');
  assert(a.button,stage + ': booking button missing');
 }
 assert(actual[2].text.includes('₱1,333.33'),stage + ': Trio per-player price missing');
 assert(actual[2].text.includes('Save ₱800'),stage + ': Trio savings missing');
 mark(stage+' promo order, prices, labels and icons',{titles:actual.map(a=>a.name)});
}
async function openTrio(){
 const trio=cards.filter({has:page.locator('h3',{hasText:/^TRIO$/})});
 // Normally cards are all visible. If a future compact section hides them,
 // use its visible View All control before clicking the Trio card.
 if(!await trio.isVisible()){
   const more=page.getByRole('button',{name:/^View All$/i}).filter({visible:true}).first();
   if(await more.count()) await more.click();
 }
 await trio.locator('.program-interest').click();
 const form=page.locator('#pkgV21Form');
 await form.waitFor({state:'visible'});
 await page.waitForFunction(() => document.querySelectorAll('#pkgV21Players .pkg-v21-player').length===3 && document.querySelectorAll('#pkgV21Sessions .pkg-v21-session').length===3, null, {timeout:30000});
 assert.match(clean(await page.locator('#pkgV21Types').textContent()),/Trio Coaching/i);
 assert.equal(clean(await page.locator('#pkgV21Total').textContent()),'₱4,000');
 assert.equal(await page.locator('#pkgV21Players [data-first]').count(),3);
 assert.equal(await page.locator('#pkgV21Players [data-last]').count(),3);
 assert.equal(await page.locator('#pkgV21Sessions .pkg-v21-session').count(),3);
 assert(!(await page.locator('#pkgV21GroupWrap').isVisible()),'Trio must not allow a variable group size');
 assert(await page.locator('#pkgV21Reserve').isDisabled(),'Empty form must not allow reservation');
 mark('Trio booking form: exactly 3 participants, 3 sessions, ₱4,000, submission disabled');
 await page.screenshot({path:path.join(artifact,'trio-booking.png'),animations:'disabled'});
 await page.locator('#pkgV21Close').click();
}
let failure;
try {
 const response=await page.goto(base.href,{waitUntil:'domcontentloaded',timeout:60000});
 assert(response?.ok(),'Live URL did not return HTTP success');
 diagnostics.release=await grid.getAttribute('data-pickyla-release');
 diagnostics.scripts=await page.locator('script[src]').evaluateAll(nodes=>nodes.map(n=>new URL(n.src).pathname));
 console.log('Live release:',diagnostics.release,'scripts:',diagnostics.scripts.join(', '));
 await verifyPromos('Fresh visit');
 await page.locator('#programs').screenshot({path:path.join(artifact,'programs-fresh.png'),animations:'disabled',timeout:30000});
 await openTrio();
 // Keep the same browser context so existing HTTP caches and service worker can be exercised.
 // A worker is not guaranteed to activate in every headless WebKit environment; report that explicitly.
 diagnostics.serviceWorkerBefore=await page.evaluate(async()=>{
  if(!('serviceWorker' in navigator))return {supported:false,controlled:false};
  const active=await Promise.race([navigator.serviceWorker.ready.then(r=>!!r.active),new Promise(resolve=>setTimeout(()=>resolve(false),10000))]);
  return {supported:true,active,controlled:!!navigator.serviceWorker.controller};
 });
 await page.reload({waitUntil:'domcontentloaded',timeout:60000});
 await verifyPromos('Same-session reload');
 diagnostics.serviceWorkerAfter=await page.evaluate(()=>({supported:'serviceWorker' in navigator,controlled:!!navigator.serviceWorker?.controller}));
 console.log('Service worker:',JSON.stringify({before:diagnostics.serviceWorkerBefore,after:diagnostics.serviceWorkerAfter}));
 await page.locator('#programs').screenshot({path:path.join(artifact,'programs-reloaded.png'),animations:'disabled',timeout:30000});
 await openTrio();
 assert.equal(diagnostics.pageErrors.length,0,'Uncaught JavaScript errors: '+diagnostics.pageErrors.join('; '));
 mark('No uncaught JavaScript errors');
 diagnostics.result='passed';
} catch(e){
 failure=e; diagnostics.result='failed'; diagnostics.failure=String(e.stack||e);
 console.error(diagnostics.failure);
 await page.screenshot({path:path.join(artifact,'failure.png'),fullPage:true,animations:'disabled',timeout:10000}).catch(()=>{});
} finally{
 await fs.writeFile(path.join(artifact,'diagnostics.json'),JSON.stringify(diagnostics,null,2));
 console.log('BROWSER_RESULT '+JSON.stringify({profile:target,result:diagnostics.result,dnsMode:diagnostics.dnsMode,release:diagnostics.release,checks:diagnostics.checks,serviceWorkerBefore:diagnostics.serviceWorkerBefore,serviceWorkerAfter:diagnostics.serviceWorkerAfter,pageErrors:diagnostics.pageErrors,failure:diagnostics.failure}));
 await browser.close();
}
if(failure) process.exitCode=1;
