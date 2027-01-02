// Optional real-browser smoke test. Install Playwright and its Chromium first.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../index.mjs';
import { renderKhqr, crc16 } from '../khqr.mjs';
const server=createApp({dbPath:':memory:'});
let browser;
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  // The baseline assertions below were written against the English UI. New visitors now
  // default to Khmer, so pin an explicit saved English preference for the baseline legs;
  // fresh unpinned contexts later in this file verify the Khmer default and switching.
  const pinEnglish=async ctx=>{await ctx.addInitScript(()=>{try{if(!localStorage.getItem('sdabnovel-lang'))localStorage.setItem('sdabnovel-lang','en');}catch{}});};
  await pinEnglish(context);
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const walletSelectors=['#heroWalletOpen','#walletOpen','#walletSheet','#profileWallet','#profileCoins','#heroCoins','#headerCoins','.wallet-coin','.wallet-float','.wallet-pill'];
  const assertNoWalletUI=async where=>{
    for(const sel of walletSelectors){
      assert.equal(await page.locator(sel).count(),0,`${sel} should be removed (${where})`);
    }
    assert.equal(/\bcoins?\b/i.test(await page.locator('#appBar').innerText()),false,`app bar has no coin label (${where})`);
  };
  // Mobile home: the coin wallet pill/float are gone and the app bar search stays visible.
  await page.goto(origin+'/?theme=light');
  await page.locator('#homeSearch').waitFor({state:'visible'});
  await assertNoWalletUI('home');
  // Library view is the screenshot regression case: no coin icon overlapping search.
  await page.locator('#dock [data-view-btn="library"]').click();
  await page.locator('#viewLibrary').waitFor({state:'visible'});
  await page.locator('#homeSearch').waitFor({state:'visible'});
  await assertNoWalletUI('library');
  assert.equal(await page.locator('#homeSearch .wallet-coin').count(),0);
  // Profile tab opens sign-in for a guest; Create account opens the dedicated
  // sign-up modal, and registering shows the account without any coin card.
  await page.locator('#dock [data-view-btn="profile"]').click();
  await page.locator('#profileSignin').waitFor({state:'visible'});
  await page.locator('#registerSubmit').click();
  await page.locator('#signupSheet').waitFor({state:'visible'});
  assert.equal(await page.locator('#authSheet').isVisible(),false,'sign-in modal stays closed when opening sign-up from profile');
  assert.equal(await page.locator('#signupSheetTitle').textContent(),'Create account');
  assert.equal(await page.locator('#signupFirstName').isVisible(),true,'sign-up modal has first name field');
  assert.equal(await page.locator('#signupLastName').isVisible(),true,'sign-up modal has last name field');
  assert.equal(await page.locator('#signupSheetGoogle').isVisible(),true,'sign-up modal offers Google sign-in');
  await page.locator('#signupFirstName').fill('Smoke');
  await page.locator('#signupLastName').fill('Tester');
  await page.locator('#signupEmail').fill('smoke@example.test');
  await page.locator('#signupPassword').fill('smoke-password-12345');
  await page.locator('#signupSheetSubmit').click();
  await page.locator('#libEmail').waitFor({state:'visible'});
  assert.equal(await page.locator('#libEmail').textContent(),'smoke@example.test');
  await assertNoWalletUI('profile');
  assert.equal(/\bcoins?\b/i.test(await page.locator('#viewProfile').innerText()),false);
  await page.goto(origin+'/?theme=light');
  await page.locator('#homeSearch').waitFor({state:'visible'});
  for(const width of [320,390,810,1280]){
    await page.setViewportSize({width,height:844});
    await page.locator('#homeSearch').waitFor({state:'visible'});
    await assertNoWalletUI(`home ${width}px`);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('#dock [data-view-btn="library"]').click();
  await page.locator('#viewLibrary').waitFor({state:'visible'});
  await page.locator('#homeSearch').waitFor({state:'visible'});
  await assertNoWalletUI('library 390px');

  await page.goto(origin+'/?book=lantern-at-dawn');
  await page.locator('#bookDetailTitle').waitFor({state:'visible'});
  assert.equal(await page.locator('#bookDetailTitle').textContent(),'The Lantern at Dawn');
  await page.locator('#drawerSave').click();
  await page.locator('#bookCommentInput').fill('Actual browser smoke comment');
  await page.locator('#bookCommentSend').click();
  await page.getByText('Actual browser smoke comment',{exact:true}).waitFor();
  await page.locator('#drawerRead').click();
  await page.getByText('When the rain stopped',{exact:false}).first().waitFor();
  await page.locator('#readerClose').click();
  await page.locator('#drawerPlay').click();
  await page.locator('#npList [data-ch="1"]').click();
  await page.locator('#player').waitFor({state:'visible'});
  await page.waitForFunction(async()=>{
    const session=await fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json());
    const progress=JSON.parse(session.state?.['sdabnovel-progress']||'{}');
    return progress['lantern-at-dawn']?.pos>0;
  },{},{timeout:15000});
  // Monthly Pass profile card: loading state resolves into dynamic inactive values,
  // then the checkout modal keeps its minimalist layout, sticky footer, legal sections.
  let releaseSub;
  const subGate=new Promise(resolve=>{releaseSub=resolve;});
  await page.route('**/api/subscription',async route=>{await subGate;await route.continue();});
  await page.goto(origin+'/?theme=light&view=profile',{waitUntil:'domcontentloaded'});
  await page.locator('#profileAccount').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.getElementById('profilePassCard')?.classList.contains('is-loading')&&document.getElementById('profilePassBadge')?.textContent==='Checking…');
  assert.equal(await page.locator('#profilePassCard').getAttribute('aria-busy'),'true');
  assert.equal(await page.locator('#profilePassAmount').textContent(),'—');
  assert.equal(await page.locator('#profilePassDetail').textContent(),'Checking membership…');
  assert.equal(await page.locator('#profilePassCounts').isHidden(),true);
  releaseSub();
  await page.waitForFunction(()=>document.getElementById('profilePassBadge')?.textContent==='Inactive');
  await page.unroute('**/api/subscription');
  await page.locator('#libEmail').waitFor({state:'visible'});
  assert.equal(await page.locator('#libSaved').textContent(),'1');
  assert.equal(await page.locator('#profilePassAmount').textContent(),'$2.00');
  assert.equal(await page.locator('#profilePassPeriod').textContent(),'/ month');
  assert.equal(await page.locator('#profilePassDetail').textContent(),'No active membership');
  assert.equal(await page.locator('#profilePassCounts').textContent(),'1 book · 2 chapters');
  assert.equal(await page.locator('#profilePassTerms').textContent(),'Manual renewal · No auto billing');
  assert.equal(await page.locator('#profilePassBtnLabel').textContent(),'Get Monthly Pass');
  assert.equal(await page.locator('#profilePassCard .lucide-book-open').count(),1);
  assert.equal(await page.locator('#profilePassCard .lucide-arrow-right').count(),1);
  assert.equal(await page.locator('#profilePassCard .pass-profile-icon svg').getAttribute('stroke-width'),'1.75');
  assert.equal(await page.locator('#profilePassCard .pass-profile-btn-icon svg').getAttribute('stroke-width'),'1.75');
  assert.equal(await page.locator('#profilePassCard').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(250, 249, 246)');
  assert.equal(await page.locator('#profilePassCard').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(232, 230, 225)');
  assert.equal(await page.locator('#profilePassBtn').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(245, 198, 75)');
  assert.equal(await page.locator('#profilePassBtn').evaluate(el=>getComputedStyle(el).color),'rgb(23, 23, 23)');
  assert.equal(await page.locator('#profilePassCard').getByRole('link').count(),0);
  await page.locator('#profilePassBtn').click();
  await page.locator('#passSheet').waitFor({state:'visible'});
  assert.equal(await page.locator('.pass-brand-name').textContent(),'SdabNovel');
  assert.equal(await page.locator('#passDialogTitle').textContent(),'Monthly Pass');
  assert.equal(await page.locator('.pass-price-amount').textContent(),'$2.00');
  assert.equal(await page.locator('.pass-price-period').textContent(),'/ month');
  assert.equal(await page.locator('.pass-status-label').textContent(),'Not subscribed');
  assert.equal(await page.locator('.pass-brand').locator('svg,img').count(),0);
  assert.equal(await page.locator('.pass-included .pass-sec-title').textContent(),'Included');
  assert.equal(await page.locator('.pass-included .pass-book-title').count(),1);
  assert.equal(await page.locator('.pass-book-icon .lucide-book-open').count(),1);
  assert.equal(await page.locator('.pass-method .pass-sec-title').textContent(),'Payment method');
  assert.equal(await page.locator('.pass-method-copy strong').textContent(),'ABA / KHQR');
  assert.equal(await page.locator('.pass-method-icon .lucide-credit-card').count(),1);
  assert.equal(await page.locator('.pass-acc-chevron .lucide-chevron-right').count(),2);
  assert.equal(await page.locator('.pass-acc-sub').textContent(),'Manual renewal · No automatic billing');
  assert.equal(await page.locator('#passClose').count(),1);
  await page.locator('#passFooter').getByText('$2.00 USD',{exact:true}).waitFor();
  await page.locator('#passFooter').getByText('Payments unavailable',{exact:true}).waitFor();
  assert.equal(await page.locator('#passBody').getByText('Payments unavailable',{exact:true}).count(),0);
  const order=await page.evaluate(()=>{
    const s=document.querySelector('#passSheet');
    const all=[...s.querySelectorAll('*')];
    return ['.pass-chrome','#passDialogTitle','.pass-price','.pass-status','.pass-hero-note','.pass-included','.pass-method','#pass-acc-btn-terms','#pass-acc-btn-refund','#passFooter .pass-total','#passFooter .pass-cta','.pass-footer-links'].map(sel=>{const el=s.querySelector(sel);return el?all.indexOf(el):-1;});
  });
  assert.equal(order.every((v,i)=>v>=0&&(i===0||v>order[i-1])),true,`section order ${order}`);
  assert.equal(await page.evaluate(()=>{const b=document.getElementById('passBody'),f=document.getElementById('passFooter');return b.contains(f);}),false);
  await page.waitForFunction(()=>{const r=document.getElementById('passFooter').getBoundingClientRect();return r.height>0&&r.top>=0&&r.bottom<=window.innerHeight+1;});
  const footerBox=await page.locator('#passFooter').boundingBox();
  assert.ok(footerBox&&footerBox.y>=0&&footerBox.y+footerBox.height<=845,`footer visible ${JSON.stringify(footerBox)}`);
  for(const name of ['Terms','Privacy','Support']){
    assert.equal(await page.locator('.pass-footer-links').getByRole('link',{name,exact:true}).count(),1,name);
  }
  assert.equal(await page.locator('#passBody').getByRole('link',{name:/top up/i}).count(),0);
  assert.equal(/\bcoins?\b/i.test(await page.locator('#passSheet').innerText()),false);
  assert.equal(await page.locator('#pass-acc-btn-terms').getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('#pass-acc-panel-terms').evaluate(el=>el.inert),true);
  await page.locator('#pass-acc-btn-terms').click();
  assert.equal(await page.locator('#pass-acc-btn-terms').getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('#pass-acc-panel-terms').evaluate(el=>el.inert),false);
  await page.locator('#pass-acc-panel-terms').getByText('No automatic billing or recurring charges',{exact:false}).waitFor();
  await page.locator('#pass-acc-panel-terms').getByRole('link',{name:'Terms of Service',exact:true}).waitFor();
  await page.locator('#pass-acc-btn-refund').click();
  await page.locator('#pass-acc-panel-refund').getByText('Refund requests can be made within 7 days of payment.',{exact:true}).waitFor();
  await page.locator('#pass-acc-panel-refund').getByRole('link',{name:'Read full Refund Policy',exact:true}).waitFor();
  await page.locator('#pass-acc-btn-terms').click();
  assert.equal(await page.locator('#pass-acc-panel-terms').evaluate(el=>el.inert),true);
  await page.locator('#passClose').click();
  await page.locator('#passSheet').waitFor({state:'hidden'});
  // Payment status page states while signed in: unknown order and missing order param.
  await page.goto(origin+'/payment/success?order=missing-browser-smoke');
  await page.locator('#sxTitle').waitFor({state:'visible'});
  assert.equal(await page.locator('#sxTitle').textContent(),'Order not found');
  await page.goto(origin+'/payment/success');
  await page.locator('#sxTitle').waitFor({state:'visible'});
  assert.equal(await page.locator('#sxTitle').textContent(),'Payment link incomplete');
  // KHQRPay hosted checkout redirects back with status/payment_id/reference_id;
  // the page must recognize reference_id as the order id.
  await page.goto(origin+'/payment/success?status=success&payment_id=pay_test_redirect&reference_id=missing-browser-smoke');
  await page.locator('#sxTitle').waitFor({state:'visible'});
  assert.equal(await page.locator('#sxTitle').textContent(),'Order not found');
  await page.goto(origin+'/payment/success?status=failed&payment_id=pay_test_redirect&reference_id=link%3Aabc');
  await page.locator('#sxTitle').waitFor({state:'visible'});
  assert.equal(await page.locator('#sxTitle').textContent(),'Payment link incomplete');
  await page.goto(origin+'/?view=profile');
  await page.locator('#libSignOut').waitFor({state:'visible'});
  await page.locator('#libSignOut').click();
  await page.locator('#signinEmail').waitFor({state:'visible'});
  // Payment status page requires sign-in when signed out.
  await page.goto(origin+'/payment/success?order=missing-browser-smoke');
  await page.locator('#sxTitle').waitFor({state:'visible'});
  assert.equal(await page.locator('#sxTitle').textContent(),'Sign in to view this payment');
  // Active membership + enabled KHQRPay checkout (test key) on a temp database:
  // dynamic expiry, green status indicator, Renew pass CTA and light/dark tokens.
  const tmpDir=mkdtempSync(join(tmpdir(),'sdabnovel-smoke-'));
  let activeServer;
  try{
    activeServer=createApp({dbPath:join(tmpDir,'smoke.sqlite'),paymentOptions:{secretKey:'kp_test_browser_smoke',webhookSecret:''}});
    await new Promise(resolve=>activeServer.listen(0,'127.0.0.1',resolve));
    const activeOrigin='http://127.0.0.1:'+activeServer.address().port;
    const ctx2=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await pinEnglish(ctx2);
    const p2=await ctx2.newPage();
    p2.on('pageerror',error=>errors.push('active: '+error.message));
    await p2.goto(activeOrigin+'/?theme=dark&view=profile');
    await p2.locator('#registerSubmit').click();
    await p2.locator('#signupSheet').waitFor({state:'visible'});
    await p2.locator('#signupFirstName').fill('Active');
    await p2.locator('#signupLastName').fill('Member');
    await p2.locator('#signupEmail').fill('active@example.test');
    await p2.locator('#signupPassword').fill('smoke-password-12345');
    await p2.locator('#signupSheetSubmit').click();
    await p2.locator('#libEmail').waitFor({state:'visible'});
    const now=Date.now();
    const expiresAt=now+21*24*60*60*1000;
    const db2=new DatabaseSync(join(tmpDir,'smoke.sqlite'));
    const user=db2.prepare('SELECT id FROM users WHERE email=?').get('active@example.test');
    db2.prepare("INSERT INTO subscriptions(user_id,plan_id,status,started_at,expires_at,revoked_at,last_order_id,updated_at) VALUES(?,?,?,?,?,NULL,?,?)").run(user.id,'monthly-pass','active',now,expiresAt,'smoke_order',now);
    db2.close();
    await p2.reload();
    await p2.waitForFunction(()=>document.getElementById('profilePassBadge')?.textContent==='Active');
    const expectedDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(expiresAt));
    assert.equal(await p2.locator('#profilePassHeading').textContent(),'Monthly Pass');
    assert.equal(await p2.locator('#profilePassAmount').textContent(),'$2.00');
    assert.equal(await p2.locator('#profilePassPeriod').textContent(),'/ month');
    assert.equal(await p2.locator('#profilePassDetail').textContent(),'Access until '+expectedDate);
    assert.equal(await p2.locator('#profilePassCounts').textContent(),'1 book · 2 chapters');
    assert.equal(await p2.locator('#profilePassTerms').textContent(),'Manual renewal · No auto billing');
    assert.equal(await p2.locator('#profilePassBtnLabel').textContent(),'Renew pass');
    assert.equal(await p2.locator('#profilePassCard').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(23, 23, 23)');
    assert.equal(await p2.locator('#profilePassCard').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(48, 48, 48)');
    assert.equal(await p2.locator('.pass-profile-amount').evaluate(el=>getComputedStyle(el).color),'rgb(245, 242, 235)');
    assert.equal(await p2.locator('.pass-profile-access').evaluate(el=>getComputedStyle(el).color),'rgb(168, 168, 168)');
    assert.equal(await p2.locator('.pass-profile-divider').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(48, 48, 48)');
    assert.equal(await p2.locator('.pass-profile-icon').evaluate(el=>getComputedStyle(el).color),'rgb(245, 198, 75)');
    assert.equal(await p2.locator('.pass-profile-dot').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(123, 203, 155)');
    assert.equal(await p2.locator('#profilePassBadge').evaluate(el=>getComputedStyle(el).color),'rgb(123, 203, 155)');
    assert.equal(await p2.locator('#profilePassBtn').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(245, 198, 75)');
    assert.equal(await p2.locator('#profilePassBtn').evaluate(el=>getComputedStyle(el).color),'rgb(23, 23, 23)');
    assert.equal(await p2.locator('#profilePassCard .pass-profile-icon svg').getAttribute('stroke-width'),'1.75');
    assert.equal(await p2.locator('#profilePassCard .pass-profile-btn-icon svg').getAttribute('stroke-width'),'1.75');
    await p2.locator('#profilePassBtn').click();
    await p2.locator('#passSheet').waitFor({state:'visible'});
    await p2.locator('.pass-status.is-active').waitFor();
    assert.equal(await p2.locator('.pass-status-label').textContent(),'Active until '+expectedDate);
    assert.equal(await p2.locator('.pass-status-dot').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(88, 214, 141)');
    assert.equal(await p2.locator('.pass-hero-note').textContent(),'Renew now to extend your pass by one month.');
    assert.equal(await p2.locator('.pass-sec-meta').textContent(),'1 playable book');
    assert.equal(await p2.locator('.pass-method-copy span').textContent(),'via KHQRPay');
    assert.equal(await p2.locator('.pass-acc-sub').textContent(),'Manual renewal · No automatic billing');
    assert.equal(await p2.locator('.pass-acc-chevron .lucide-chevron-right').count(),2);
    assert.equal(await p2.locator('.pass-status-when').count(),0);
    assert.equal(await p2.locator('#passFooter .pass-cta').textContent(),'Renew pass');
    assert.equal(await p2.locator('#passFooter .pass-cta').isDisabled(),false);
    assert.equal(await p2.locator('#passFooter').getByText('$2.00 USD',{exact:true}).count(),1);
    assert.equal(await p2.evaluate(()=>document.documentElement.classList.contains('theme-dark')),true);
    assert.equal(await p2.locator('.pass-sheet-inner').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(18, 18, 18)');
    assert.equal(await p2.locator('#passFooter .pass-cta').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(245, 198, 75)');
    await p2.locator('#passClose').click();
    await p2.locator('#passSheet').waitFor({state:'hidden'});
    await p2.goto(activeOrigin+'/?theme=light&view=profile');
    await p2.waitForFunction(()=>document.getElementById('profilePassBadge')?.textContent==='Active');
    assert.equal(await p2.locator('#profilePassCard').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(250, 249, 246)');
    assert.equal(await p2.locator('#profilePassCard').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(232, 230, 225)');
    assert.equal(await p2.locator('.pass-profile-amount').evaluate(el=>getComputedStyle(el).color),'rgb(23, 23, 23)');
    assert.equal(await p2.locator('.pass-profile-access').evaluate(el=>getComputedStyle(el).color),'rgb(107, 107, 107)');
    assert.equal(await p2.locator('.pass-profile-divider').evaluate(el=>getComputedStyle(el).borderTopColor),'rgb(232, 230, 225)');
    assert.equal(await p2.locator('.pass-profile-icon').evaluate(el=>getComputedStyle(el).color),'rgb(184, 134, 30)');
    assert.equal(await p2.locator('.pass-profile-dot').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(22, 131, 74)');
    assert.equal(await p2.locator('#profilePassBadge').evaluate(el=>getComputedStyle(el).color),'rgb(22, 131, 74)');
    assert.equal(await p2.locator('#profilePassBtn').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(245, 198, 75)');
    assert.equal(await p2.locator('#profilePassBtn').evaluate(el=>getComputedStyle(el).color),'rgb(23, 23, 23)');
    await p2.locator('#profilePassBtn').click();
    await p2.locator('#passSheet').waitFor({state:'visible'});
    await p2.locator('.pass-status.is-active').waitFor();
    assert.equal(await p2.evaluate(()=>document.documentElement.classList.contains('theme-light')),true);
    assert.equal(await p2.locator('.pass-sheet-inner').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(251, 249, 244)');
    assert.equal(await p2.locator('#passFooter .pass-cta').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(245, 198, 75)');
    assert.equal(await p2.locator('.pass-status-dot').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(23, 131, 74)');
    await p2.locator('#passClose').click();
    await p2.locator('#passSheet').waitFor({state:'hidden'});
    // Expired state (past expiration in DB) keeps a dynamic expiry date and Renew pass CTA.
    const expiredAt=now-24*60*60*1000;
    const formatDate=ms=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(ms));
    const db3=new DatabaseSync(join(tmpDir,'smoke.sqlite'));
    db3.prepare('UPDATE subscriptions SET expires_at=?, status=? WHERE user_id=?').run(expiredAt,'active',user.id);
    db3.close();
    await p2.goto(activeOrigin+'/?theme=light&view=profile');
    await p2.waitForFunction(()=>document.getElementById('profilePassBadge')?.textContent==='Expired');
    assert.equal(await p2.locator('#profilePassDetail').textContent(),'Expired on '+formatDate(expiredAt));
    assert.equal(await p2.locator('#profilePassBtnLabel').textContent(),'Renew pass');
    assert.equal(await p2.locator('.pass-profile-dot').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(154, 91, 8)');
    // Revoked state shows red indicator and stays actionable.
    const revokedAt=now-12*60*60*1000;
    const db4=new DatabaseSync(join(tmpDir,'smoke.sqlite'));
    db4.prepare('UPDATE subscriptions SET status=?, revoked_at=? WHERE user_id=?').run('revoked',revokedAt,user.id);
    db4.close();
    await p2.goto(activeOrigin+'/?theme=dark&view=profile');
    await p2.waitForFunction(()=>document.getElementById('profilePassBadge')?.textContent==='Revoked');
    assert.equal(await p2.locator('#profilePassDetail').textContent(),'Revoked on '+formatDate(revokedAt));
    assert.equal(await p2.locator('#profilePassBtnLabel').textContent(),'Renew pass');
    assert.equal(await p2.locator('.pass-profile-dot').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 138, 138)');
    // Responsive card alignment with the account card and no horizontal overflow.
    for(const width of [320,390,810,960,1280]){
      await p2.setViewportSize({width,height:900});
      assert.equal(await p2.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`no horizontal overflow at ${width}px`);
      assert.equal(await p2.evaluate(()=>{
        const c=document.getElementById('profilePassCard').getBoundingClientRect();
        const a=document.querySelector('.prof-account').getBoundingClientRect();
        return Math.abs(c.left-a.left)<1&&Math.abs(c.right-a.right)<1;
      }),true,`card aligned with profile account at ${width}px`);
    }
    await ctx2.close();
  }finally{
    if(activeServer)await new Promise(resolve=>activeServer.close(resolve));
    try{rmSync(tmpDir,{recursive:true,force:true});}catch{}
  }
  // =====================================================================
  // Localization (EN/KM) coverage: dictionaries, live switching, state
  // preservation, search, account sync, pass/payment states, offline PWA,
  // responsive overflow/Khmer clipping, and XSS safety.
  // =====================================================================
  const KHMER=/[\u1780-\u17FF]/;
  const flattenKeys=(obj,prefix='',out=[])=>{
    for(const [k,v] of Object.entries(obj)){
      const full=prefix?prefix+'.'+k:k;
      if(v&&typeof v==='object'&&!Array.isArray(v))flattenKeys(v,full,out);else out.push(full);
    }
    return out;
  };
  let localeKeys=[];
  try{
    const en=JSON.parse(readFileSync(new URL('../../i18n/locales/en.json',import.meta.url),'utf8'));
    const km=JSON.parse(readFileSync(new URL('../../i18n/locales/km.json',import.meta.url),'utf8'));
    localeKeys=[...new Set([...flattenKeys(en),...flattenKeys(km)])];
  }catch{}
  const waitLang=async(p,lang)=>{await p.waitForFunction(l=>document.documentElement.lang===l,lang,{timeout:6000});};
  // Async waitForFunction predicates resolve immediately (a Promise is truthy), so poll account state from Node.
  const waitSessionLang=async(page,lang)=>{
    const deadline=Date.now()+8000;
    let last=null;
    while(Date.now()<deadline){
      last=await page.evaluate(async()=>{try{const r=await fetch('/api/session');const j=await r.json();return (j&&j.state&&j.state['sdabnovel-lang'])??null;}catch{return null;}});
      if(last===lang)return;
      await page.waitForTimeout(150);
    }
    throw new Error(`account sdabnovel-lang did not become ${lang} (last: ${last})`);
  };
  const setLangWhileOpen=async(p,lang)=>{
    await p.evaluate(l=>{
      const b=document.querySelector(`#langSeg [data-lang="${l}"]`);
      if(!b)throw new Error('missing language control [data-lang="'+l+'"]');
      b.click();
    },lang);
    await waitLang(p,lang);
  };
  const setLangViaSettings=async(p,lang,{keepOpen=false}={})=>{
    if(!(await p.locator('#settingsSheet').isVisible().catch(()=>false))){
      await p.locator('#settingsBtn').click();
      await p.locator('#settingsSheet').waitFor({state:'visible'});
    }
    await p.locator(`#langSeg [data-lang="${lang}"]`).click();
    await waitLang(p,lang);
    if(!keepOpen){
      await p.locator('#settingsClose').click();
      await p.locator('#settingsSheet').waitFor({state:'hidden'});
    }
  };
  const assertNoRawKeys=async(p,label)=>{
    assert.ok(localeKeys.length>0,`i18n dictionaries must exist before checking rendered keys (${label})`);
    const info=await p.evaluate(keys=>{
      const text=document.body.innerText||'';
      const found=keys.filter(k=>k.length>2&&text.includes(k));
      const placeholders=text.match(/\{[a-zA-Z_][a-zA-Z0-9_]*\}/g)||[];
      const untranslated=[];
      for(const el of document.querySelectorAll('[data-i18n]')){
        const cs=getComputedStyle(el);
        if(cs.display==='none'||cs.visibility==='hidden')continue;
        const key=el.getAttribute('data-i18n');
        if(key&&el.textContent.trim()===key)untranslated.push(key);
      }
      return {found:[...new Set(found)],placeholders:[...new Set(placeholders)],untranslated:[...new Set(untranslated)]};
    },localeKeys);
    assert.deepEqual(info.found,[],`raw translation keys visible (${label}): ${info.found.join(', ')}`);
    assert.deepEqual(info.placeholders,[],`unresolved placeholders visible (${label}): ${info.placeholders.join(', ')}`);
    assert.deepEqual(info.untranslated,[],`data-i18n keys still raw (${label}): ${info.untranslated.join(', ')}`);
    const missing=await p.evaluate(async()=>{
      try{
        const m=await import(location.origin+'/i18n/index.mjs');
        if(typeof m.getMissingKeys==='function'){
          const tracked=m.getMissingKeys();
          return Array.isArray(tracked)?tracked:Object.keys(tracked||{});
        }
        return null;
      }catch{return null;}
    });
    if(Array.isArray(missing))assert.deepEqual(missing,[],`missing translation keys recorded (${label}): ${missing.join(', ')}`);
  };
  const snapshotSubscription=()=>({
    paymentsEnabled:false,paymentMode:'disabled',
    subscriptionPlan:{id:'monthly-pass',name:'SdabNovel Monthly Pass',amountCents:200,priceUsd:'2.00',currency:'USD',durationUnit:'month',durationCount:1,renewalType:'manual',manualRenewal:true,autoRenew:false,renewalNote:'Manual renewal only. Your pass lasts 1 calendar month from confirmed payment and expires on that date unless you pay again.',merchantName:'SdabNovel',freeChaptersRemainFree:true,eligibleBooks:[],eligibilitySummary:{playableBookCount:0,totalChapterCount:0,freeChapterCount:0,paidChapterCount:0,summaryText:'0 playable books'},pricingPolicy:{summary:'The $2.00 USD monthly pass unlocks every playable book and chapter while active; free chapters always stay free.'},refundPolicy:{windowDays:7,revokesActivePass:true,summary:'Approved refunds require Order ID and ABA transaction reference, are returned to the original payment method, and immediately revoke the active pass.'}},
    eligibleBooks:[],eligibilitySummary:{playableBookCount:0,totalChapterCount:0,freeChapterCount:0,paidChapterCount:0,summaryText:'0 playable books'},
    subscription:{planId:'monthly-pass',active:false,status:'none',startsAt:null,expiresAt:null,revokedAt:null,manualRenewal:true},orders:[]
  });

  // --- A. Default Khmer for new users, saved preference, Settings order, persistence ---
  {
    assert.ok(localeKeys.length>0,'i18n/locales/en.json + km.json must exist');
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-default: '+e.message));
    // Delay app.js to verify the pre-paint language hook sets html lang before the module boots.
    await p.route('**/app.js',async route=>{await new Promise(r=>setTimeout(r,350));await route.continue();});
    await p.goto(origin+'/?theme=light',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>document.documentElement.lang==='km',{},{timeout:5000});
    await p.locator('#dock').waitFor({state:'visible',timeout:10000});
    await p.locator('#homeSearch').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>localStorage.getItem('sdabnovel-lang')),null,'default Khmer does not force-write a saved preference');
    assert.match(await p.locator('#dock [data-view-btn="home"] .dock-label').innerText(),KHMER,'dock labels render Khmer by default');
    assert.match(await p.locator('#appBar').innerText(),KHMER,'app bar renders Khmer by default');
    await assertNoRawKeys(p,'default Khmer home');
    // Settings: Language control above Appearance, Khmer active.
    await p.locator('#settingsBtn').click();
    await p.locator('#settingsSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('#langSeg [data-lang="km"]').getAttribute('aria-pressed'),'true','Khmer segment active by default');
    assert.equal(await p.locator('#langSeg [data-lang="en"]').getAttribute('aria-pressed'),'false');
    assert.equal(await p.evaluate(()=>{const l=document.getElementById('langSeg'),t=document.getElementById('themeSeg');return !!(l&&t)&&!!(l.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING);}),true,'Settings Language control must sit above Appearance');
    assert.match(await p.locator('#settingsTitle').innerText(),KHMER,'Settings title localized');
    assert.match(await p.locator('#settingsSheet').innerText(),KHMER);
    await assertNoRawKeys(p,'Khmer settings');
    const settingsKm=await p.locator('#settingsSheet').innerText();
    // Switch to English with a real click; sheet stays open; html lang + storage update.
    await p.locator('#langSeg [data-lang="en"]').click();
    await waitLang(p,'en');
    assert.equal(await p.locator('#settingsSheet').isVisible(),true,'settings sheet remains open after switching language');
    assert.equal(await p.locator('#settingsTitle').innerText(),'Settings');
    assert.equal(await p.locator('#langSeg [data-lang="en"]').getAttribute('aria-pressed'),'true');
    assert.equal(await p.evaluate(()=>localStorage.getItem('sdabnovel-lang')),'en');
    assert.equal(await p.locator('#dock [data-view-btn="home"] .dock-label').innerText(),'Home');
    assert.notEqual(await p.locator('#settingsSheet').innerText(),settingsKm,'settings content changed from Khmer to English');
    await assertNoRawKeys(p,'English settings');
    await p.locator('#settingsClose').click();
    await p.locator('#settingsSheet').waitFor({state:'hidden'});
    // Persistence after reload, navigation, and a fresh page in the same context (PWA restart equivalent).
    await p.reload();
    await p.locator('#dock').waitFor({state:'visible'});
    await p.locator('#homeSearch').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'en','English persists after reload');
    await p.goto(origin+'/?book=lantern-at-dawn');
    await p.locator('#bookDetailTitle').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'en','English persists across navigation');
    const p2=await ctx.newPage();
    await p2.goto(origin+'/?view=library');
    await p2.locator('#viewLibrary').waitFor({state:'visible'});
    assert.equal(await p2.evaluate(()=>document.documentElement.lang),'en','English persists in a new page/context session');
    await p2.close();
    // Switch back to Khmer and verify persistence again.
    await p.goto(origin+'/?theme=light');
    await p.locator('#homeSearch').waitFor({state:'visible'});
    await setLangViaSettings(p,'km');
    await p.reload();
    await p.locator('#dock').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'km','Khmer preference persists after reload');
    await p.locator('#dock [data-view-btn="home"]').click();
    await assertNoRawKeys(p,'Khmer after reload');
    await ctx.close();
  }

  // --- B. Live switching preserves theme, view, scroll, open dialogs, form input, playback ---
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await ctx.addInitScript(()=>{
      window.__qaAudios=[];
      window.__qaMedia={play:0,pause:0};
      const OrigAudio=window.Audio;
      window.Audio=function(...args){const inst=new OrigAudio(...args);window.__qaAudios.push(inst);return inst;};
      window.Audio.prototype=OrigAudio.prototype;
      const origPlay=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){window.__qaMedia.play++;return origPlay.apply(this,arguments);};
      const origPause=HTMLMediaElement.prototype.pause;
      HTMLMediaElement.prototype.pause=function(){window.__qaMedia.pause++;return origPause.apply(this,arguments);};
    });
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-live: '+e.message));
    await p.goto(origin+'/?theme=dark');
    await p.locator('#homeSearch').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.documentElement.lang==='km');
    // Scroll + theme preservation through a real Settings switch. Open the sheet via DOM click:
    // Playwright's locator click auto-scrolls the sticky app bar into view before app code runs,
    // which would move scrollY before the language switch is even exercised.
    await p.evaluate(()=>window.scrollTo(0,700));
    await p.waitForTimeout(120);
    const scrollBefore=await p.evaluate(()=>Math.round(window.scrollY));
    const urlBefore=p.url();
    await p.evaluate(()=>{document.getElementById('settingsBtn').click();});
    await p.locator('#settingsSheet').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>Math.round(window.scrollY)),scrollBefore,'opening Settings keeps the page scroll position');
    await p.locator('#langSeg [data-lang="en"]').click();
    await waitLang(p,'en');
    assert.equal(await p.evaluate(()=>Math.round(window.scrollY)),scrollBefore,'language switch keeps the page scroll position');
    assert.equal(await p.evaluate(()=>document.documentElement.classList.contains('theme-dark')),true,'theme preserved through language switch');
    await p.locator('#settingsClose').click();
    await p.locator('#settingsSheet').waitFor({state:'hidden'});
    const scrollAfter=await p.evaluate(()=>Math.round(window.scrollY));
    assert.ok(Math.abs(scrollAfter-scrollBefore)<=2,`scroll position preserved (${scrollBefore} -> ${scrollAfter})`);
    assert.equal(p.url(),urlBefore,'language switch does not navigate');
    // Every primary view switches live without leaving the view.
    for(const [view,sel,enLabel] of [['library','#viewLibrary','Library'],['community','#viewCommunity','Community'],['profile','#viewProfile','Sign in'],['shorts','#viewShorts','of\\s+\\d+']]){
      if(view==='shorts'){
        // On the 390px viewport the "Listen" nav entry lives in the desktop header;
        // trigger its click handler directly to branch into Shorts without reloading.
        await p.evaluate(()=>document.querySelector('[data-view-btn="shorts"]').click());
      }else{
        await p.locator(`#dock [data-view-btn="${view}"]`).click();
      }
      await p.locator(sel).waitFor({state:'visible'});
      // Shorts is a full-screen branch with no Settings button; drive the shared
      // language control directly via its DOM click handler while the view stays open.
      const switchLang=lang=>view==='shorts'?setLangWhileOpen(p,lang):setLangViaSettings(p,lang);
      await switchLang('km');
      assert.equal(await p.locator(sel).isVisible(),true,`${view} view stays visible after switching to KM`);
      assert.match(await p.locator(sel).innerText(),KHMER,`${view} view renders Khmer`);
      await assertNoRawKeys(p,`Khmer ${view}`);
      await switchLang('en');
      assert.equal(await p.locator(sel).isVisible(),true,`${view} view stays visible after switching to EN`);
      assert.match(await p.locator(sel).innerText(),new RegExp(enLabel,'i'),`${view} view renders English`);
      await assertNoRawKeys(p,`English ${view}`);
    }
    await p.locator('#dock [data-view-btn="home"]').click();
    await p.locator('#viewHome').waitFor({state:'visible'});
    // Search overlay: open dialog + unsaved input survive a language switch.
    await p.locator('#homeSearch').click();
    await p.locator('#searchOverlay').waitFor({state:'visible'});
    await p.locator('#searchInput').fill('lantern');
    await p.locator('.search-row').first().waitFor();
    await setLangWhileOpen(p,'km');
    assert.equal(await p.locator('#searchOverlay').isVisible(),true,'search dialog stays open while switching');
    assert.equal(await p.locator('#searchInput').inputValue(),'lantern','unsaved search input preserved');
    assert.equal(await p.locator('.search-row').count()>=1,true,'search results remain after switching');
    await assertNoRawKeys(p,'Khmer search dialog');
    await p.keyboard.press('Escape');
    await p.locator('#searchOverlay').waitFor({state:'hidden'});
    // Book drawer + reader dialog live switching.
    const liveEmail=`i18n-live-${Date.now()}@example.test`;
    const liveReg=await ctx.request.post(origin+'/api/auth/register',{data:{email:liveEmail,password:'i18n-live-password-12345'},headers:{Origin:origin}});
    assert.equal(liveReg.status(),201,'live switching test account registered');
    await p.goto(origin+'/?book=lantern-at-dawn&theme=dark');
    await p.locator('#bookDetailTitle').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.documentElement.lang==='km');
    const titleKm=await p.locator('#bookDetailTitle').innerText();
    assert.match(titleKm,KHMER,'book title uses Khmer metadata when available');
    assert.match(await p.locator('#drawer').innerText(),KHMER);
    await assertNoRawKeys(p,'Khmer book drawer');
    await setLangWhileOpen(p,'en');
    assert.equal(await p.locator('#bookDetailTitle').isVisible(),true,'book drawer stays open while switching');
    assert.equal(await p.locator('#bookDetailTitle').innerText(),'The Lantern at Dawn','English title restored from original metadata');
    await assertNoRawKeys(p,'English book drawer');
    await setLangWhileOpen(p,'km');
    assert.match(await p.locator('#bookDetailTitle').innerText(),KHMER,'Khmer title restored live');
    // Reader dialog live switching keeps content and open state.
    await p.locator('#drawerRead').click();
    await p.locator('#reader').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.getElementById('readerPassage')?.textContent.trim().length>0);
    const passage=await p.locator('#readerPassage').innerText();
    await assertNoRawKeys(p,'Khmer reader');
    await setLangWhileOpen(p,'en');
    assert.equal(await p.locator('#reader').isVisible(),true,'reader stays open while switching');
    assert.equal(await p.locator('#readerPassage').innerText(),passage,'reader chapter body unchanged by language switch');
    await assertNoRawKeys(p,'English reader');
    await setLangWhileOpen(p,'km');
    assert.equal(await p.locator('#reader').isVisible(),true);
    assert.equal(await p.locator('#readerPassage').innerText(),passage);
    await p.locator('#readerClose').click();
    await p.locator('#reader').waitFor({state:'hidden'});
    // Player: real native audio must keep playing uninterrupted across language switches.
    await p.locator('#drawerPlay').click();
    await p.locator('#npList [data-ch="1"]').click();
    await p.locator('#np').waitFor({state:'visible'});
    await p.locator('#player').waitFor({state:'visible'});
    await p.waitForFunction(()=>{const a=window.__qaAudios?.[0];return !!a&&!a.paused&&a.currentTime>0.15;},{},{timeout:15000});
    // Closing the full player parks the same dialog as the mini bar clone (#np.is-bar, body.np-bar).
    /* Parked at rest: body.np-bar + #np.is-bar with the clone raised. The parked
       state intentionally keeps .is-morph on #np; expanding clears both is-bar and is-morph. */
    const waitNpParked=()=>p.waitForFunction(()=>{const d=document.getElementById('np');const c=document.getElementById('npBarClone');return document.body.classList.contains('np-bar')&&!!d&&d.open&&d.classList.contains('is-bar')&&!!c&&c.classList.contains('is-up');},null,{timeout:10000});
    const waitNpExpanded=()=>p.waitForFunction(()=>{const d=document.getElementById('np');return !!d&&d.open&&!d.classList.contains('is-bar')&&!d.classList.contains('is-morph');},null,{timeout:10000});
    await p.locator('#npClose').click();
    await waitNpParked();
    assert.equal(await p.locator('#npBarClone').isVisible(),true,'parked mini bar clone visible after closing full player');
    const mediaState=()=>p.evaluate(()=>{const a=window.__qaAudios[0];return {count:window.__qaAudios.length,paused:a.paused,src:a.src,t:a.currentTime,plays:window.__qaMedia.play,pauses:window.__qaMedia.pause,theme:document.documentElement.className.includes('theme-dark')};});
    const beforeMedia=await mediaState();
    assert.equal(beforeMedia.paused,false,'audio is playing before language switch');
    await setLangViaSettings(p,'en',{keepOpen:true});
    await p.waitForTimeout(350);
    const afterEn=await mediaState();
    assert.equal(afterEn.count,beforeMedia.count,'player Audio instance not recreated on language switch');
    assert.equal(afterEn.paused,false,'playback continues while switching to English');
    assert.equal(afterEn.src,beforeMedia.src,'audio source unchanged across language switch');
    assert.equal(afterEn.plays,beforeMedia.plays,'playback not restarted by language switch');
    assert.equal(afterEn.pauses,beforeMedia.pauses,'playback not paused by language switch');
    assert.ok(afterEn.t>=beforeMedia.t,'audio position never resets on language switch');
    assert.equal(afterEn.theme,true,'theme preserved while playing');
    await p.locator('#settingsClose').click();
    await p.locator('#settingsSheet').waitFor({state:'hidden'});
    // Full player open: switching language keeps the dialog open and audio playing.
    await p.locator('#npBarClone').click();
    await waitNpExpanded();
    await setLangWhileOpen(p,'km');
    await p.waitForTimeout(250);
    const afterNp=await mediaState();
    assert.equal(afterNp.paused,false,'playback continues while full player is open');
    assert.equal(afterNp.src,beforeMedia.src,'full-player language switch keeps the same audio');
    assert.equal(afterNp.plays,beforeMedia.plays,'full-player language switch does not restart audio');
    assert.equal(afterNp.pauses,beforeMedia.pauses,'full-player language switch does not pause audio');
    assert.equal(await p.locator('#np').isVisible(),true,'full player stays open after switching language');
    await assertNoRawKeys(p,'Khmer full player');
    await p.locator('#npClose').click();
    await waitNpParked();
    await p.evaluate(()=>{try{window.__qaAudios[0].pause();}catch{}});
    await ctx.close();
  }

  // --- B2. Guest play gate: play/listen affordances open the auth modal and resume after sign-in ---
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('auth-gate: '+e.message));
    await p.goto(origin+'/?theme=dark');
    await p.locator('#homeSearch').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.documentElement.lang==='km');
    // Hero Listen CTA opens the sign-in modal instead of starting playback.
    await p.locator('.trend-panel.is-current .trend-cta').click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('#authSheet').evaluate(el=>el.open),true,'auth modal opens as a native modal dialog');
    assert.equal(await p.locator('#player').isVisible(),false,'guest playback does not start from the hero CTA');
    assert.equal(await p.locator('#np').isVisible(),false,'player dialog stays closed for guests');
    assert.match(await p.locator('#authSheetTitle').innerText(),KHMER,'auth modal title is localized in Khmer');
    assert.match(await p.locator('#authSheet .auth-lede').innerText(),KHMER,'auth modal subtitle is localized in Khmer');
    const kmSignInTitle=await p.locator('#authSheetTitle').innerText();
    const kmSignUpTitle=await p.locator('#signupSheetTitle').textContent();
    assert.match(kmSignUpTitle,KHMER,'sign-up modal title is localized in Khmer');
    assert.notEqual(kmSignInTitle,kmSignUpTitle,'sign-in and sign-up modals have distinct titles');
    assert.equal(await p.locator('#authSheetGoogle').isVisible(),true,'sign-in modal offers Google sign-in');
    assert.equal(await p.locator('#authSheetGoogle .auth-google-mark svg').count(),1,'Google mark is rendered');
    const kmNote=await p.locator('#authSheetFreeNote').innerText();
    assert.match(kmNote,KHMER,'free-chapter note is localized in Khmer');
    assert.match(kmNote,/2/,'free-chapter note states the 2 free chapters');
    assert.equal(await p.locator('#authSheetRemember').isChecked(),true,'Remember me is checked by default');
    assert.equal(await p.locator('#authSheetPassword').getAttribute('type'),'password');
    assert.equal(await p.locator('#authSheetForgot').getAttribute('href'),'/support?lang=km','Forgot password link follows the active language');
    await assertNoRawKeys(p,'Khmer auth modal');
    // Password visibility toggle.
    await p.locator('#authSheetPwToggle').click();
    assert.equal(await p.locator('#authSheetPassword').getAttribute('type'),'text','eye toggle reveals the password');
    assert.equal(await p.locator('#authSheetPwToggle').getAttribute('aria-pressed'),'true');
    assert.match(await p.locator('#authSheetPwToggle').getAttribute('aria-label'),KHMER,'eye label is localized');
    await p.locator('#authSheetPwToggle').click();
    assert.equal(await p.locator('#authSheetPassword').getAttribute('type'),'password');
    // Client-side validation stays localized and updates live when the language changes.
    await p.locator('#authSheetEmail').fill('not-an-email');
    await p.locator('#authSheetPassword').fill('short');
    await p.locator('#authSheetSubmit').click();
    await p.locator('#authSheetError').waitFor({state:'visible'});
    assert.match(await p.locator('#authSheetError').innerText(),KHMER,'validation error is localized in Khmer');
    await setLangWhileOpen(p,'en');
    assert.equal(await p.locator('#authSheet').isVisible(),true,'auth modal stays open across a live language switch');
    assert.equal(await p.locator('#authSheetTitle').innerText(),'Sign in');
    assert.equal(await p.locator('#authSheetError').innerText(),'Enter a valid email address.','validation error refreshes in English');
    assert.match(await p.locator('#authSheetFreeNote').innerText(),/Only 2 chapters are free/,'free-chapter note refreshes in English');
    assert.equal(await p.locator('#authSheetForgot').getAttribute('href'),'/support?lang=en');
    assert.equal(await p.locator('#authSheetGoogle').innerText(),'Continue with Google','Google option label is localized in English');
    assert.equal(await p.locator('#signupSheetTitle').textContent(),'Create account','sign-up title is localized in English and distinct from sign-in');
    assert.equal(await p.locator('#authSheet').evaluate(el=>el.open),true);
    await assertNoRawKeys(p,'English auth modal');
    // Google sign-in while unconfigured explains inline without leaving the modal.
    const urlBeforeGoogle=p.url();
    await p.locator('#authSheetGoogle').click();
    await p.locator('#authSheetError').waitFor({state:'visible'});
    assert.equal(await p.locator('#authSheetError').innerText(),"Google sign-in isn't configured yet. Please continue with email.");
    assert.equal(await p.locator('#authSheet').isVisible(),true,'sign-in modal stays open when Google is unconfigured');
    assert.equal(p.url(),urlBeforeGoogle,'unconfigured Google click does not navigate');
    // Switching to the dedicated sign-up modal carries the email and keeps a distinct form.
    await p.locator('#authSheetEmail').fill('gate-switch@example.test');
    await p.locator('#authSheetRegister').click();
    await p.locator('#signupSheet').waitFor({state:'visible'});
    await p.locator('#authSheet').waitFor({state:'hidden'});
    assert.equal(await p.locator('#signupSheet').evaluate(el=>el.open),true,'sign-up opens as its own native modal dialog');
    assert.equal(await p.locator('#signupSheetTitle').innerText(),'Create account');
    assert.notEqual(await p.locator('#signupSheetTitle').innerText(),await p.locator('#authSheetTitle').textContent(),'sign-up and sign-in titles remain distinct');
    assert.equal(await p.locator('#signupFirstName').isVisible(),true,'sign-up modal has first name field');
    assert.equal(await p.locator('#signupLastName').isVisible(),true,'sign-up modal has last name field');
    assert.equal(await p.locator('#signupEmail').inputValue(),'gate-switch@example.test','email carries from sign-in to sign-up');
    assert.equal(await p.locator('#signupSheetGoogle').isVisible(),true,'sign-up modal offers Google sign-in');
    assert.match(await p.locator('#signupSheetFreeNote').innerText(),/Only 2 chapters are free/,'sign-up modal states the 2 free chapters');
    assert.equal(await p.locator('#signupSheet .auth-brandline').innerText(),'SdabNovel © 2027');
    await assertNoRawKeys(p,'English sign-up modal');
    // Required names and password strength meter respond inline.
    await p.locator('#signupSheetSubmit').click();
    await p.locator('#signupSheetError').waitFor({state:'visible'});
    assert.equal(await p.locator('#signupSheetError').innerText(),'Enter your first name.');
    assert.equal(await p.locator('#signupSheetStrength').getAttribute('data-score'),'0');
    assert.equal(await p.locator('#signupSheetStrengthText').isHidden(),true,'empty password hides the strength label');
    await p.locator('#signupPassword').fill('short');
    assert.equal(await p.locator('#signupSheetStrength').getAttribute('data-score'),'1');
    assert.equal(await p.locator('#signupSheetStrength').getAttribute('aria-valuenow'),'25');
    assert.equal(await p.locator('#signupSheetStrengthText').innerText(),'Weak');
    await p.locator('#signupPassword').fill('Very-Strong-Pass-2027!');
    assert.equal(await p.locator('#signupSheetStrength').getAttribute('data-score'),'4');
    assert.equal(await p.locator('#signupSheetStrength').getAttribute('aria-valuenow'),'100');
    assert.equal(await p.locator('#signupSheetStrengthText').innerText(),'Strong');
    await p.locator('#signupSheetPwToggle').click();
    assert.equal(await p.locator('#signupPassword').getAttribute('type'),'text','sign-up eye toggle reveals the password');
    assert.equal(await p.locator('#signupSheetPwToggle').getAttribute('aria-label'),'Hide password');
    await p.locator('#signupSheetPwToggle').click();
    assert.equal(await p.locator('#signupPassword').getAttribute('type'),'password');
    await p.locator('#signupSheetGoogle').click();
    await p.locator('#signupSheetError').waitFor({state:'visible'});
    assert.equal(await p.locator('#signupSheetError').innerText(),"Google sign-in isn't configured yet. Please continue with email.");
    assert.equal(await p.locator('#signupSheet').isVisible(),true,'sign-up modal stays open when Google is unconfigured');
    assert.equal(p.url(),urlBeforeGoogle,'unconfigured Google click in sign-up does not navigate');
    // Live language switch keeps the sign-up dialog, inputs and strength state.
    await p.locator('#signupFirstName').fill('Dara');
    await setLangWhileOpen(p,'km');
    assert.equal(await p.locator('#signupSheet').isVisible(),true,'sign-up modal stays open across a live language switch');
    assert.match(await p.locator('#signupSheetTitle').innerText(),KHMER,'sign-up title refreshes to Khmer');
    assert.match(await p.locator('#signupSheetFreeNote').innerText(),KHMER,'sign-up free-chapter note refreshes to Khmer');
    assert.equal(await p.locator('#signupSheetError').innerText(),'ការចូលដោយ Google មិនទាន់បានកំណត់នៅឡើយទេ។ សូមបន្តដោយប្រើអ៊ីមែល។','sign-up error refreshes in Khmer');
    assert.equal(await p.locator('#signupFirstName').inputValue(),'Dara','first name input preserved across language switch');
    assert.equal(await p.locator('#signupEmail').inputValue(),'gate-switch@example.test','email input preserved across language switch');
    assert.equal(await p.locator('#signupPassword').inputValue(),'Very-Strong-Pass-2027!','password input preserved across language switch');
    assert.equal(await p.locator('#signupSheetStrengthText').innerText(),'រឹងមាំ','strength label refreshes to Khmer');
    await assertNoRawKeys(p,'Khmer sign-up modal');
    await setLangWhileOpen(p,'en');
    assert.equal(await p.locator('#signupSheetTitle').innerText(),'Create account');
    assert.equal(await p.locator('#signupSheetStrengthText').innerText(),'Strong');
    // Returning to sign-in carries the email back and clears stale errors.
    await p.locator('#signupSheetSignin').click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    await p.locator('#signupSheet').waitFor({state:'hidden'});
    assert.equal(await p.locator('#authSheetTitle').innerText(),'Sign in');
    assert.equal(await p.locator('#authSheetEmail').inputValue(),'gate-switch@example.test','email carries back to sign-in');
    assert.equal(await p.locator('#authSheetError').isHidden(),true,'sign-in error cleared after returning from sign-up');
    assert.equal(await p.locator('#authSheetRemember').isChecked(),true,'Remember me default restored');
    await p.locator('#authSheetClose').click();
    await p.locator('#authSheet').waitFor({state:'hidden'});
    // Shorts listen action is gated too (pick the seeded narrated title).
    await p.evaluate(()=>document.querySelector('[data-view-btn="shorts"]').click());
    const narratedShort=p.locator('.short[data-slug="lantern-at-dawn"] [data-act="listen"]');
    await narratedShort.waitFor({state:'visible'});
    await narratedShort.click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('#np').isVisible(),false,'Shorts listen does not start guest playback');
    await p.locator('#authSheetClose').click();
    await p.locator('#authSheet').waitFor({state:'hidden'});
    // Book drawer: reader listen and chapter rows are gated; drawer Listen registers and resumes the picker.
    const email=`qa-gate-${Date.now()}@example.test`;
    const password='qa-gate-password-12345';
    await p.goto(origin+'/?book=lantern-at-dawn&theme=dark');
    await p.locator('#bookDetailTitle').waitFor({state:'visible'});
    await p.locator('#drawerRead').click();
    await p.locator('#reader').waitFor({state:'visible'});
    await p.locator('#readerListen').click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('#np').isVisible(),false,'reader Listen does not start guest playback');
    assert.match(await p.locator('#authSheetFreeNote').innerText(),/Only 2 chapters are free/);
    await p.locator('#authSheetClose').click();
    await p.locator('#authSheet').waitFor({state:'hidden'});
    await p.locator('#readerClose').click();
    await p.locator('#reader').waitFor({state:'hidden'});
    await p.locator('#drawerPlay').click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('#toc').isVisible(),false,'chapter picker stays closed until the guest signs in');
    await p.locator('#authSheetEmail').fill(email);
    await p.locator('#authSheetPassword').fill(password);
    await p.locator('#authSheetRemember').click();
    assert.equal(await p.locator('#authSheetRemember').isChecked(),false,'Remember me can be unchecked');
    await p.locator('#authSheetRegister').click();
    await p.locator('#signupSheet').waitFor({state:'visible'});
    await p.locator('#authSheet').waitFor({state:'hidden'});
    assert.equal(await p.locator('#signupEmail').inputValue(),email,'email carries from sign-in to sign-up');
    // Switching back preserves the unchecked Remember me state; switching again keeps both.
    await p.locator('#signupSheetSignin').click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    await p.locator('#signupSheet').waitFor({state:'hidden'});
    assert.equal(await p.locator('#authSheetEmail').inputValue(),email,'email preserved when switching back to sign-in');
    assert.equal(await p.locator('#authSheetRemember').isChecked(),false,'Remember me stays unchecked across modal switches');
    await p.locator('#authSheetRegister').click();
    await p.locator('#signupSheet').waitFor({state:'visible'});
    await p.locator('#authSheet').waitFor({state:'hidden'});
    assert.equal(await p.locator('#signupEmail').inputValue(),email,'email still carried on second switch');
    await p.locator('#signupFirstName').fill('Gate');
    await p.locator('#signupLastName').fill('Tester');
    await p.locator('#signupPassword').fill(password);
    await p.locator('#signupSheetSubmit').click();
    await p.locator('#toc.is-picker').waitFor({state:'visible',timeout:12000});
    const sess=await p.evaluate(()=>fetch('/api/session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()));
    assert.equal(sess.user?.email,email,'registering from the play gate creates a real account');
    assert.equal(sess.user?.firstName,'Gate','sign-up persists first name');
    assert.equal(sess.user?.lastName,'Tester','sign-up persists last name');
    const sessionCookie=(await ctx.cookies()).find(c=>c.name==='sdab_session');
    assert.ok(sessionCookie,'session cookie set after registering');
    assert.equal(sessionCookie.expires,-1,'unchecked Remember me stores a browser-session cookie');
    await p.locator('#npList .np-ch[data-ch="1"]').click();
    await p.locator('#player').waitFor({state:'visible',timeout:10000});
    await p.locator('#np').waitFor({state:'visible',timeout:10000});
    await ctx.close();
  }

  // --- B3. Google OAuth handoff: configured state, remember flag, pending play, error returns ---
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await pinEnglish(ctx);
    await ctx.route('**/api/session',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({user:null,state:{},google:true})}));
    await ctx.route(/\/api\/auth\/google\/start(\?|$)/,route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Google stub</title><p id="google-stub">Google OAuth stub</p>'}));
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('google-auth: '+e.message));
    await p.goto(origin+'/?theme=dark');
    await p.locator('#homeSearch').waitFor({state:'visible'});
    const heroSlug=await p.locator('.trend-panel.is-current').getAttribute('data-slug');
    await p.locator('.trend-panel.is-current .trend-cta').click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    // Configured Google button starts the server OAuth handoff instead of showing the unconfigured notice.
    assert.equal(await p.locator('#authSheetError').isHidden(),true);
    await p.locator('#authSheetRemember').click();
    assert.equal(await p.locator('#authSheetRemember').isChecked(),false);
    await p.locator('#authSheetGoogle').click();
    await p.waitForURL(/\/api\/auth\/google\/start\?/);
    const startUrl=new URL(p.url());
    assert.equal(startUrl.pathname,'/api/auth/google/start');
    assert.equal(startUrl.searchParams.get('remember'),'0','unchecked Remember me is forwarded to Google OAuth');
    assert.equal(startUrl.searchParams.get('next'),'/?theme=dark','current page is forwarded as the OAuth return target');
    const handoff=await p.evaluate(()=>({
      pending:(()=>{try{return JSON.parse(sessionStorage.getItem('sdabnovel-pending-play')||'null');}catch{return null;}})(),
      mode:(()=>{try{return sessionStorage.getItem('sdabnovel-google-mode');}catch{return null;}})()
    }));
    assert.ok(handoff.pending&&handoff.pending.slug===heroSlug,'pending play intent is saved before redirecting to Google');
    assert.equal(handoff.mode,'signin','Google handoff records the sign-in mode');
    // OAuth denial returns to the original guarded action with a localized error and a cleaned URL.
    await p.goto(origin+'/?theme=dark&auth=google&authError=access_denied');
    await p.locator('#authSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('#authSheetError').innerText(),'Google sign-in was cancelled.');
    assert.equal(await p.locator('#authSheetTitle').innerText(),'Sign in');
    assert.match(await p.locator('#authSheetFreeNote').innerText(),/Only 2 chapters are free/,'pending action note is restored after Google error');
    const returnedUrl=new URL(p.url());
    assert.equal(returnedUrl.searchParams.has('auth'),false,'auth param is removed from the URL');
    assert.equal(returnedUrl.searchParams.has('authError'),false,'authError param is removed from the URL');
    assert.equal(returnedUrl.searchParams.get('theme'),'dark','unrelated query params are preserved');
    await p.locator('#authSheetClose').click();
    await p.locator('#authSheet').waitFor({state:'hidden'});
    // Profile return without pending play surfaces the error on the inline sign-in form.
    await p.evaluate(()=>{try{sessionStorage.removeItem('sdabnovel-pending-play');}catch{}});
    await p.goto(origin+'/?view=profile&auth=google&authError=email_unverified');
    await p.locator('#profileSignin').waitFor({state:'visible'});
    assert.equal(await p.locator('#signinError').innerText(),"Your Google email isn't verified. Please use email sign-up instead.");
    assert.equal(new URL(p.url()).searchParams.has('auth'),false,'auth param stripped on profile return');
    assert.equal(new URL(p.url()).searchParams.get('view'),'profile','profile view kept on Google return');
    // Sign-up mode returns to the dedicated sign-up modal with the error.
    await p.evaluate(()=>{try{sessionStorage.setItem('sdabnovel-google-mode','signup');}catch{}});
    await p.goto(origin+'/?auth=google&authError=unavailable');
    await p.locator('#signupSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('#signupSheetError').innerText(),'Google sign-in is temporarily unavailable. Please try again or use email.');
    assert.equal(new URL(p.url()).searchParams.has('auth'),false,'auth param stripped on sign-up return');
    await p.locator('#signupSheetClose').click();
    await p.locator('#signupSheet').waitFor({state:'hidden'});
    // Google button inside the sign-up modal also hands off to the server with its own mode.
    await p.locator('.trend-panel.is-current .trend-cta').click();
    await p.locator('#authSheet').waitFor({state:'visible'});
    await p.locator('#authSheetRegister').click();
    await p.locator('#signupSheet').waitFor({state:'visible'});
    await p.locator('#signupSheetGoogle').click();
    await p.waitForURL(/\/api\/auth\/google\/start\?/);
    const signupStart=new URL(p.url());
    assert.equal(signupStart.searchParams.get('next'),'/','sign-up Google handoff returns to the home page');
    assert.equal(signupStart.searchParams.get('remember'),null,'default Remember me keeps a persistent Google session');
    assert.equal(await p.evaluate(()=>{try{return sessionStorage.getItem('sdabnovel-google-mode');}catch{return null;}}),'signup','Google handoff records the sign-up mode');
    await ctx.close();
  }

  // --- C. Khmer metadata search, English search, stable slugs/routes/progress ---
  const catalogRes=await fetch(origin+'/api/catalog').then(r=>r.json());
  const kmBook=catalogRes.books.find(b=>b.slug==='lantern-at-dawn');
  assert.ok(kmBook,'lantern-at-dawn present in catalog');
  assert.equal(typeof kmBook.titleKm,'string','catalog exposes additive titleKm metadata');
  assert.match(kmBook.titleKm,KHMER,'seed Khmer title metadata present for search');
  assert.equal(kmBook.t,'The Lantern at Dawn','English catalog title unchanged');
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-search: '+e.message));
    await p.goto(origin+'/');
    await p.locator('#homeSearch').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.documentElement.lang==='km');
    await p.locator('#homeSearch').click();
    await p.locator('#searchOverlay').waitFor({state:'visible'});
    // English search still works while Khmer is active.
    await p.locator('#searchInput').fill('lantern');
    await p.locator('[data-search="lantern-at-dawn"]').waitFor({state:'visible'});
    // Khmer metadata search matches the same stable slug.
    const khmerQuery=kmBook.titleKm.trim().slice(0,8);
    await p.locator('#searchInput').fill(khmerQuery);
    await p.locator('[data-search="lantern-at-dawn"]').waitFor({state:'visible',timeout:4000});
    const kmRowText=await p.locator('[data-search="lantern-at-dawn"]').innerText();
    assert.match(kmRowText,KHMER,'Khmer search result displays Khmer metadata');
    // Khmer genre/tag metadata search also matches.
    if(Array.isArray(kmBook.tagsKm)&&kmBook.tagsKm[0]){
      await p.locator('#searchInput').fill(kmBook.tagsKm[0].slice(0,6));
      await p.locator('[data-search="lantern-at-dawn"]').waitFor({state:'visible',timeout:4000});
    }
    // Opening the Khmer result routes to the same stable slug and saves under it.
    await p.locator('#searchInput').fill(khmerQuery);
    await p.locator('[data-search="lantern-at-dawn"]').click();
    await p.locator('#bookDetailTitle').waitFor({state:'visible'});
    assert.match(await p.locator('#bookDetailTitle').innerText(),KHMER);
    await p.locator('#drawerSave').click();
    await p.waitForFunction(()=>{
      try{return JSON.parse(localStorage.getItem('sdabnovel-saved')||'[]').includes('lantern-at-dawn');}catch{return false;}
    },{},{timeout:4000});
    assert.ok(p.url().includes('book=lantern-at-dawn')||await p.evaluate(()=>JSON.parse(localStorage.getItem('sdabnovel-saved')||'[]').includes('lantern-at-dawn')),'stable book slug preserved in Khmer search flow');
    // Reader/playback progress keyed by stable slug while Khmer is active.
    await p.locator('#drawerRead').click();
    await p.locator('#reader').waitFor({state:'visible'});
    await assertNoRawKeys(p,'Khmer reader from Khmer search');
    await p.locator('#readerClose').click();
    await p.locator('#reader').waitFor({state:'hidden'});
    // Back to English: Khmer query still matches bilingual metadata; English result title renders.
    await setLangWhileOpen(p,'en');
    await p.locator('#drawer').waitFor({state:'hidden'}).catch(()=>{});
    await p.goto(origin+'/?book=lantern-at-dawn');
    await p.locator('#bookDetailTitle').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');
    assert.equal(await p.locator('#bookDetailTitle').innerText(),'The Lantern at Dawn');
    await ctx.close();
  }

  // --- D. Authenticated flows, cross-device sync, pass card/modal states, mocked payment ---
  {
    const email=`qa-i18n-${Date.now()}@example.test`;
    const password='qa-language-pass-12345';
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await ctx.route('https://checkout.example.test/**',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><p>QA mock checkout</p>'}));
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-auth: '+e.message));
    await p.goto(origin+'/?view=profile');
    await p.locator('#profileSignin').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.documentElement.lang==='km');
    assert.match(await p.locator('#profileSignin').innerText(),KHMER,'guest sign-in form localized in Khmer');
    await p.locator('#registerSubmit').click();
    await p.locator('#signupSheet').waitFor({state:'visible'});
    assert.match(await p.locator('#signupSheetTitle').innerText(),KHMER,'sign-up modal title localized in Khmer');
    assert.match(await p.locator('#signupSheet .auth-lede').innerText(),KHMER,'sign-up modal lede localized in Khmer');
    assert.match(await p.locator('#signupSheet').innerText(),KHMER,'sign-up modal localized in Khmer');
    assert.equal(await p.locator('#signupFirstName').isVisible(),true,'sign-up modal exposes first name field');
    assert.match(await p.locator('#signupSheetFreeNote').innerText(),/2/,'sign-up modal states the 2 free chapters');
    await assertNoRawKeys(p,'Khmer sign-up modal');
    await p.locator('#signupFirstName').fill('ណារា');
    await p.locator('#signupLastName').fill('សុខ');
    await p.locator('#signupEmail').fill(email);
    await p.locator('#signupPassword').fill(password);
    await p.locator('#signupSheetSubmit').click();
    await p.locator('#libEmail').waitFor({state:'visible'});
    assert.equal(await p.locator('#libEmail').innerText(),email,'account email unchanged across localization');
    // Loading pass card state in Khmer (delayed real subscription response).
    let releaseSub;
    const subGate=new Promise(resolve=>{releaseSub=resolve;});
    let subRouteDone;
    const subRouteDoneP=new Promise(resolve=>{subRouteDone=resolve;});
    await p.route('**/api/subscription',async route=>{
      await subGate;
      try{await route.continue();}catch{}
      finally{subRouteDone();}
    });
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('#profileAccount').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.getElementById('profilePassCard')?.classList.contains('is-loading'));
    assert.match(await p.locator('#profilePassDetail').innerText(),KHMER,'loading pass card detail localized in Khmer');
    assert.match(await p.locator('#profilePassBadge').innerText(),KHMER,'loading pass badge localized in Khmer');
    await assertNoRawKeys(p,'Khmer pass loading card');
    releaseSub();
    await Promise.race([subRouteDoneP,p.waitForTimeout(4000)]);
    await p.unroute('**/api/subscription');
    await p.waitForFunction(()=>!document.getElementById('profilePassCard')?.classList.contains('is-loading'));
    assert.equal(await p.locator('#profilePassAmount').innerText(),'$2.00','USD pass amount unchanged in Khmer');
    assert.match(await p.locator('#profilePassHeading').innerText(),KHMER,'profile pass heading localized');
    assert.match(await p.locator('#profilePassCard').innerText(),KHMER,'inactive pass card localized');
    assert.equal(/\bInactive\b/.test(await p.locator('#profilePassCard').innerText()),false,'no leftover English Inactive label in Khmer card');
    await assertNoRawKeys(p,'Khmer profile pass card');
    // Pass modal in Khmer; live switch to English and back while open.
    await p.locator('#profilePassBtn').click();
    await p.locator('#passSheet').waitFor({state:'visible'});
    assert.equal(await p.locator('.pass-price-amount').innerText(),'$2.00','modal USD price unchanged in Khmer');
    assert.equal(await p.locator('.pass-brand-name').innerText(),'SdabNovel','merchant brand unchanged');
    assert.match(await p.locator('#passDialogTitle').innerText(),KHMER,'pass modal title localized in Khmer');
    assert.match(await p.locator('.pass-method').innerText(),KHMER,'payment method section localized in Khmer');
    assert.match(await p.locator('.pass-included .pass-sec-title').innerText(),KHMER);
    assert.match(await p.locator('#passFooter').innerText(),/\$2\.00/,'total shows $2.00 in Khmer');
    await assertNoRawKeys(p,'Khmer pass modal');
    const kmModalText=await p.locator('#passSheet').innerText();
    await setLangWhileOpen(p,'en');
    assert.equal(await p.locator('#passSheet').isVisible(),true,'pass modal stays open while switching');
    assert.equal(await p.locator('#passDialogTitle').innerText(),'Monthly Pass');
    assert.equal(await p.locator('.pass-price-amount').innerText(),'$2.00');
    assert.equal(await p.locator('#passFooter').getByText('$2.00 USD',{exact:true}).count(),1,'USD total identical in English');
    assert.notEqual(await p.locator('#passSheet').innerText(),kmModalText);
    await assertNoRawKeys(p,'English pass modal');
    await setLangWhileOpen(p,'km');
    await p.locator('#passClose').click();
    await p.locator('#passSheet').waitFor({state:'hidden'});
    // Account language sync: locale preference stored in /api/state and applied on sign-in.
    await waitSessionLang(p,'km');
    await setLangViaSettings(p,'en');
    await waitSessionLang(p,'en');
    assert.equal(await p.evaluate(()=>localStorage.getItem('sdabnovel-lang')),'en');
    const ctx2=await browser.newContext({viewport:{width:1280,height:800}});
    const p2=await ctx2.newPage();
    p2.on('pageerror',e=>errors.push('i18n-device2: '+e.message));
    await p2.goto(origin+'/?view=profile');
    await p2.locator('#signinEmail').waitFor({state:'visible'});
    await p2.locator('#signinEmail').fill(email);
    await p2.locator('#signinPassword').fill(password);
    await p2.locator('#signinSubmit').click();
    await p2.locator('#libEmail').waitFor({state:'visible'});
    await waitLang(p2,'en');
    assert.equal(await p2.locator('#profilePassHeading').innerText(),'Monthly Pass','second device adopts account English preference');
    await setLangViaSettings(p2,'km');
    await waitSessionLang(p2,'km');
    await p.reload();
    await p.locator('#libEmail').waitFor({state:'visible'});
    await waitLang(p,'km');
    assert.match(await p.locator('#profilePassHeading').innerText(),KHMER,'language change from device 2 propagates');
    await ctx2.close();
    // Mocked membership states on profile card + modal (no real payment calls).
    const now=Date.now();
    const states=[
      {key:'active',sub:{planId:'monthly-pass',active:true,status:'active',startsAt:now-86400000,expiresAt:now+20*86400000,revokedAt:null,manualRenewal:true},badgeEn:'Active',modalClass:'is-active'},
      {key:'expired',sub:{planId:'monthly-pass',active:false,status:'expired',startsAt:now-40*86400000,expiresAt:now-2*86400000,revokedAt:null,manualRenewal:true},badgeEn:'Expired',modalClass:'is-expired'},
      {key:'revoked',sub:{planId:'monthly-pass',active:false,status:'revoked',startsAt:now-10*86400000,expiresAt:now+20*86400000,revokedAt:now-86400000,manualRenewal:true},badgeEn:'Revoked',modalClass:'is-revoked'}
    ];
    let mockSnapshot=snapshotSubscription();
    await p.route('**/api/subscription',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(mockSnapshot)}));
    for(const st of states){
      mockSnapshot={...snapshotSubscription(),subscription:st.sub};
      await p.reload();
      await p.locator('#profileAccount').waitFor({state:'visible'});
      await p.waitForFunction(()=>!document.getElementById('profilePassCard')?.classList.contains('is-loading'));
      assert.equal(await p.locator('#profilePassAmount').innerText(),'$2.00',`${st.key} USD amount unchanged in Khmer`);
      assert.match(await p.locator('#profilePassCard').innerText(),KHMER,`${st.key} pass card localized in Khmer`);
      await assertNoRawKeys(p,`Khmer ${st.key} pass card`);
      await p.locator('#profilePassBtn').click();
      await p.locator('#passSheet').waitFor({state:'visible'});
      await p.locator(`.pass-status.${st.modalClass}`).waitFor({state:'visible'});
      assert.equal(await p.locator('.pass-price-amount').innerText(),'$2.00');
      await assertNoRawKeys(p,`Khmer ${st.key} pass modal`);
      await setLangWhileOpen(p,'en');
      await p.waitForFunction(b=>(document.getElementById('profilePassBadge')?.innerText||'').includes(b),st.badgeEn,{timeout:5000});
      assert.equal(await p.locator('#profilePassAmount').innerText(),'$2.00');
      await p.locator(`.pass-status.${st.modalClass}`).waitFor({state:'visible'});
      await setLangWhileOpen(p,'km');
      await p.locator('#passClose').click();
      await p.locator('#passSheet').waitFor({state:'hidden'});
    }
    await p.unroute('**/api/subscription');
    // Mocked in-app KHQR checkout: Monthly Pass CTA -> mocked POST order -> in-app KHQR sheet
    // (no popup, no redirect) -> scan/paid polling -> Done closes both sheets -> expired -> new QR.
    const qaTlv=(tag,value)=>tag+String(Buffer.byteLength(value)).padStart(2,'0')+value;
    const qaSynthQr=ref=>{
      const raw=qaTlv('00','01')+qaTlv('01','12')+qaTlv('30','sdabnovel.test')+qaTlv('53','840')+qaTlv('54','2.00')+qaTlv('58','KH')+qaTlv('59','SDABNOVEL')+qaTlv('62',ref)+'6304';
      return raw+crc16(Buffer.from(raw));
    };
    const pendingPassSub={planId:'monthly-pass',active:false,status:'none',startsAt:null,expiresAt:null,revokedAt:null,manualRenewal:true};
    const makePendingOrder=(id,{expiresAt=Date.now()+600000,attemptNo=1}={})=>{
      const qrString=qaSynthQr(id);
      return {id,orderId:id,planId:'monthly-pass',planName:'SdabNovel Monthly Pass',amountCents:200,currency:'USD',priceUsd:'2.00',merchantName:'SdabNovel',status:'pending',channel:'khqrpay',legacy:false,paymentId:'qa_pay_'+attemptNo,attemptNo,attemptStatus:'pending',qrStatus:'pending',providerStatus:'pending',checkoutUrl:'https://checkout.example.test/qa-checkout',qrString,qrSvgUrl:'https://khqrpay.dev/api/render/khqr/'+encodeURIComponent(qrString)+'.svg',qrImage:renderKhqr(qrString),expiresAt,expiresAtIso:new Date(expiresAt).toISOString(),monitoringGap:false,late:false,periodStart:null,periodEnd:null,created:Date.now(),paidAt:null,refundedAt:null,updatedAt:Date.now(),subscription:pendingPassSub};
    };
    let currentOrder=null;
    let createCalls=0;
    let popupCount=0;
    p.on('popup',()=>{popupCount++;});
    const eligible=[{slug:'lantern-at-dawn',title:'The Lantern at Dawn',author:'SdabNovel original sample',chapterCount:2,freeChapterCount:2,paidChapterCount:0,includedInPass:true}];
    const summary={playableBookCount:1,totalChapterCount:2,freeChapterCount:2,paidChapterCount:0,summaryText:'1 playable book (2 chapters, 0 paid, 2 free)'};
    const baseSnap=snapshotSubscription();
    const enabledBase={...baseSnap,paymentsEnabled:true,paymentMode:'khqrpay',eligibleBooks:eligible,eligibilitySummary:summary,subscriptionPlan:{...baseSnap.subscriptionPlan,eligibleBooks:eligible,eligibilitySummary:summary}};
    let enabledSnapshot=enabledBase;
    await p.route('**/api/subscription',route=>{
      if(route.request().method()==='GET')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(enabledSnapshot)});
      return route.continue();
    });
    await p.route('**/api/subscription/orders',route=>{
      if(route.request().method()!=='POST')return route.continue();
      createCalls++;
      const expiresAt=createCalls===2?Date.now()+1400:Date.now()+600000;
      currentOrder=makePendingOrder('qa-order-checkout-'+createCalls,{expiresAt,attemptNo:createCalls});
      enabledSnapshot={...enabledSnapshot,orders:[currentOrder]};
      return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify(currentOrder)});
    });
    await p.route('**/api/subscription/orders/**',route=>{
      if(route.request().method()==='GET'&&currentOrder)return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(currentOrder)});
      return route.continue();
    });
    await p.reload();
    await p.locator('#profileAccount').waitFor({state:'visible'});
    await p.waitForFunction(()=>!document.getElementById('profilePassCard')?.classList.contains('is-loading'));
    await p.locator('#profilePassBtn').click();
    await p.locator('#passSheet').waitFor({state:'visible'});
    await p.locator('#passFooter .pass-cta').waitFor({state:'visible'});
    assert.equal(await p.locator('#passFooter .pass-cta').isDisabled(),false,'checkout CTA enabled when payments configured');
    assert.match(await p.locator('.pass-method').innerText(),/KHQRPay/,'payment method names KHQRPay');
    const profileUrl=p.url();
    await p.locator('#passFooter .pass-cta').click();
    await p.locator('#khqrSheet').waitFor({state:'visible'});
    await p.locator('.khqr-qr-img').waitFor({state:'visible'});
    assert.equal(p.url(),profileUrl,'checkout stays in-app (no redirect to hosted checkout)');
    assert.equal(await p.locator('#passSheet').isVisible(),true,'Monthly Pass modal stays behind the KHQR sheet');
    assert.equal(popupCount,0,'checkout does not open a popup');
    assert.equal(createCalls,1);
    // Khmer default sheet: reference layout, fully localized, values dynamic.
    const qrSrc1=await p.locator('.khqr-qr-img').getAttribute('src');
    assert.match(qrSrc1,/^data:image\/gif;base64,/,'KHQR sheet renders the locally generated QR image');
    assert.equal(await p.locator('.khqr-merchant').innerText(),'SdabNovel');
    assert.equal(await p.locator('.khqr-amount-value').innerText(),'2.00');
    assert.equal(await p.locator('.khqr-amount-cur').innerText(),'USD');
    assert.equal(await p.locator('.khqr-badge').isVisible(),true,'centre KHQR badge shown');
    assert.match(await p.locator('#khqrSheet').innerText(),KHMER,'KHQR sheet localized in Khmer');
    assert.match(await p.locator('#khqrTitle').textContent(),KHMER,'Khmer QR heading localized');
    assert.match(await p.locator('.khqr-scan').innerText(),KHMER);
    assert.match(await p.locator('#khqrDownload').innerText(),KHMER);
    assert.match(await p.locator('.khqr-helper').innerText(),KHMER);
    assert.match(await p.locator('.khqr-status-line').innerText(),KHMER);
    assert.match(await p.locator('.khqr-countdown').innerText(),KHMER);
    assert.match(await p.locator('.khqr-expiry').innerText(),KHMER);
    assert.match(await p.locator('#khqrCountdownValue').innerText(),/^\d{2}:\d{2}$/,'countdown renders mm:ss');
    assert.match(await p.locator('#khqrClose').getAttribute('aria-label'),KHMER,'close button aria-label localized');
    assert.equal(await p.locator('.khqr-legal a').count(),3,'legal links available in KHQR sheet');
    for(const href of ['/terms','/refund','/support']){
      const link=p.locator(`.khqr-legal a[href="${href}"]`);
      assert.equal(await link.count(),1,`${href} link in KHQR sheet`);
      assert.equal(await link.getAttribute('target'),'_blank');
    }
    const sheetBox=await p.locator('#khqrSheet .khqr-inner').boundingBox();
    assert.ok(sheetBox&&sheetBox.width>=388&&sheetBox.height>300,`bottom sheet spans viewport ${JSON.stringify(sheetBox)}`);
    await assertNoRawKeys(p,'Khmer in-app KHQR sheet');
    // Download QR saves a local PNG that includes the centre badge.
    {
      const [download]=await Promise.all([p.waitForEvent('download',{timeout:15000}),p.locator('#khqrDownload').click()]);
      assert.equal(download.suggestedFilename(),'sdabnovel-khqr-qa-order.png','downloaded QR PNG name');
      const dlPath=await download.path();
      assert.ok(dlPath,'download path available');
      const bytes=readFileSync(dlPath);
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a','download is a PNG');
      assert.ok(bytes.length>5000,`downloaded PNG has image data (${bytes.length} bytes)`);
    }
    await p.waitForFunction(()=>{const b=document.getElementById('khqrDownload');return b&&!b.disabled;},{},{timeout:8000});
    // Live language switch while the KHQR sheet is open keeps the sheet, QR and countdown.
    await setLangWhileOpen(p,'en');
    await p.waitForFunction(()=>document.querySelector('.khqr-scan')?.textContent==='Scan to Pay',{},{timeout:5000});
    assert.equal(await p.locator('#khqrSheet').isVisible(),true,'KHQR sheet stays open across language switch');
    assert.equal(await p.locator('.khqr-amount-value').innerText(),'2.00','amount stays USD 2.00');
    assert.equal(await p.locator('.khqr-qr-img').getAttribute('src'),qrSrc1,'QR payload unchanged across language switch');
    assert.equal(await p.locator('.khqr-qr-img').getAttribute('alt'),'KHQR payment code for $2.00 USD','English QR alt text');
    assert.equal(await p.locator('#khqrDownload').innerText(),'Download QR');
    assert.equal(await p.locator('.khqr-helper').innerText(),'and upload to Mobile Banking app supporting KHQR');
    assert.equal(await p.locator('#khqrClose').getAttribute('aria-label'),'Close payment');
    assert.equal(await p.locator('#khqrTitle').textContent(),'Scan to Pay');
    assert.match(await p.locator('#khqrCountdownValue').innerText(),/^\d{2}:\d{2}$/,'countdown still visible after language switch');
    await assertNoRawKeys(p,'English in-app KHQR sheet');
    // Scanned phase: poll detects the scan without leaving the sheet.
    currentOrder={...currentOrder,attemptStatus:'scanned',qrStatus:'scanned',providerStatus:'scanned',updatedAt:Date.now()};
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await p.waitForFunction(()=>/Payment detected/.test(document.querySelector('.khqr-status-line')?.textContent||''),{},{timeout:8000});
    assert.equal(await p.locator('.khqr-qr-img').isVisible(),true,'QR stays visible after scan');
    assert.match(await p.evaluate(()=>document.getElementById('khqrLive')?.textContent||''),/Payment detected/,'scan status announced to assistive tech');
    // Paid phase: verified webhook state arrives via polling -> confirmation view -> Done closes both sheets.
    const paidNow=Date.now(),paidExpiry=paidNow+30*86400000;
    currentOrder={...currentOrder,status:'paid',attemptStatus:'paid',qrStatus:'paid',providerStatus:'paid',checkoutUrl:null,qrString:null,qrSvgUrl:null,qrImage:null,paidAt:paidNow,periodStart:paidNow,periodEnd:paidExpiry,expiresAt:paidExpiry,expiresAtIso:new Date(paidExpiry).toISOString(),updatedAt:paidNow,subscription:{planId:'monthly-pass',active:true,status:'active',startsAt:paidNow,expiresAt:paidExpiry,revokedAt:null,manualRenewal:true}};
    enabledSnapshot={...enabledSnapshot,subscription:currentOrder.subscription,orders:[currentOrder]};
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await p.locator('#khqrDone').waitFor({state:'visible',timeout:8000});
    assert.equal(await p.locator('#khqrTitle').textContent(),'Payment confirmed');
    assert.equal(await p.locator('#khqrSheet .khqr-state--paid').isVisible(),true);
    assert.match(await p.locator('#khqrSheet .khqr-copy').innerText(),/active until/,'paid confirmation shows access expiry');
    assert.match(await p.locator('#khqrSheet .khqr-meta').innerText(),/\$2\.00 USD/,'paid receipt shows USD total');
    assert.match(await p.locator('#khqrSheet .khqr-meta').innerText(),/qa-order-checkout-1/,'paid receipt shows order id');
    assert.match(await p.locator('#khqrSheet .khqr-note').innerText(),/Manual renewal/);
    assert.equal(await p.locator('#khqrPaymentDetails').getAttribute('href'),'/payment/success?order=qa-order-checkout-1');
    assert.equal(await p.locator('#khqrDone').getAttribute('href'),null,'Done is a button');
    await assertNoRawKeys(p,'English KHQR paid confirmation');
    await p.locator('#khqrDone').click();
    await p.locator('#khqrSheet').waitFor({state:'hidden'});
    await p.locator('#passSheet').waitFor({state:'hidden'});
    await p.waitForFunction(()=>document.getElementById('profilePassBadge')?.textContent?.trim()==='Active',{},{timeout:8000});
    assert.equal(await p.locator('#profilePassAmount').innerText(),'$2.00');
    // Expired phase: local countdown flips to "QR expired"; "Create new QR" starts a fresh attempt.
    enabledSnapshot=enabledBase;
    currentOrder=null;
    await p.locator('#profilePassBtn').click();
    await p.locator('#passSheet').waitFor({state:'visible'});
    await p.waitForFunction(()=>{const b=document.querySelector('#passFooter .pass-cta');return b&&!b.disabled;},{},{timeout:6000});
    await p.locator('#passFooter .pass-cta').click();
    await p.locator('#khqrSheet').waitFor({state:'visible'});
    await p.locator('.khqr-qr-img').waitFor({state:'visible'});
    assert.equal(createCalls,2);
    const qrSrc2=await p.locator('.khqr-qr-img').getAttribute('src');
    assert.notEqual(qrSrc2,qrSrc1,'new attempt uses a distinct QR payload');
    await p.locator('#khqrNewQr').waitFor({state:'visible',timeout:8000});
    assert.equal(await p.locator('#khqrTitle').textContent(),'QR expired');
    assert.match(await p.locator('#khqrSheet .khqr-state--expired').innerText(),/QR expired/);
    await assertNoRawKeys(p,'English KHQR expired state');
    await p.locator('#khqrNewQr').click();
    await p.locator('.khqr-qr-img').waitFor({state:'visible',timeout:8000});
    assert.equal(createCalls,3,'Create new QR requests a fresh order');
    const qrSrc3=await p.locator('.khqr-qr-img').getAttribute('src');
    assert.notEqual(qrSrc3,qrSrc2,'regenerated QR differs from the expired one');
    assert.equal(await p.locator('#khqrTitle').textContent(),'Scan to Pay');
    assert.match(await p.locator('.khqr-status-line').innerText(),/Waiting for payment/);
    // Responsive layout while the KHQR sheet is open (no horizontal overflow, desktop dialog centred).
    for(const width of [320,375,390,430,768,1280]){
      await p.setViewportSize({width,height:844});
      const over=await p.evaluate(()=>({doc:document.documentElement.scrollWidth,win:window.innerWidth}));
      assert.ok(over.doc<=over.win+1,`KHQR sheet has no horizontal overflow at ${width}px (${over.doc}>${over.win})`);
      const box=await p.locator('#khqrSheet .khqr-inner').boundingBox();
      assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1,`KHQR sheet fits viewport at ${width}px ${JSON.stringify(box)}`);
      if(width>=768){
        assert.ok(box.width<=422,`desktop KHQR dialog stays compact at ${width}px (${box.width})`);
        assert.ok(Math.abs((box.x+box.width/2)-width/2)<=2,`desktop KHQR dialog centred at ${width}px`);
      }
      assert.equal(await p.locator('.khqr-qr-img').isVisible(),true,`QR visible at ${width}px`);
    }
    await p.setViewportSize({width:390,height:844});
    // Closing the KHQR sheet keeps the pass modal open and returns focus to it.
    await p.locator('#khqrClose').click();
    await p.locator('#khqrSheet').waitFor({state:'hidden'});
    assert.equal(await p.locator('#passSheet').isVisible(),true,'pass modal remains open after closing KHQR sheet');
    await p.waitForFunction(()=>document.getElementById('passSheet')?.contains(document.activeElement),{},{timeout:5000});
    await p.locator('#passClose').click();
    await p.locator('#passSheet').waitFor({state:'hidden'});
    await p.unroute('**/api/subscription/orders/**');
    await p.unroute('**/api/subscription/orders');
    await p.unroute('**/api/subscription');
    // Sign out remains functional.
    await p.goto(origin+'/?view=profile');
    await p.locator('#libSignOut').waitFor({state:'visible'});
    await p.locator('#libSignOut').click();
    await p.locator('#profileSignin').waitFor({state:'visible'});
    await ctx.close();
  }

  // --- E. Legal/support pages + payment status states in EN/KM (mocked local responses) ---
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-legal: '+e.message));
    for(const [route,enNeedle] of [['/terms','Terms of Service'],['/privacy','Privacy Policy'],['/refund','Refund Policy'],['/support','Support']]){
      await p.goto(origin+route);
      await p.waitForFunction(()=>document.documentElement.lang==='km',{},{timeout:5000});
      const kmText=await p.locator('body').innerText();
      assert.match(kmText,KHMER,`${route} renders Khmer by default`);
      assert.equal(/<script\b(?![^>]*\bsrc=)/i.test(await p.content()),false,`${route} has no inline script`);
      await assertNoRawKeys(p,`Khmer legal ${route}`);
      const toggle=p.locator('[data-lang-toggle="en"], [data-set-lang="en"], [data-lang="en"]').first();
      assert.ok(await toggle.count()>0,`${route} provides a language switch control`);
      await toggle.click();
      await waitLang(p,'en');
      const enText=await p.locator('body').innerText();
      assert.match(enText,new RegExp(enNeedle,'i'),`${route} renders English after toggle`);
      assert.notEqual(enText,kmText,`${route} language toggle changes visible text`);
      await p.reload();
      await p.waitForFunction(()=>document.documentElement.lang==='en',{},{timeout:4000});
      assert.match(await p.locator('body').innerText(),new RegExp(enNeedle,'i'),`${route} keeps saved English after reload`);
      const back=p.locator('[data-lang-toggle="km"], [data-set-lang="km"], [data-lang="km"]').first();
      await back.click();
      await waitLang(p,'km');
      if(route==='/terms'||route==='/refund')assert.match(await p.locator('body').innerText(),/\$2\.00/,`${route} USD amount unchanged`);
      await p.evaluate(()=>{try{localStorage.removeItem('sdabnovel-lang');}catch{}});
    }
    const now=Date.now();
    const baseOrder={planId:'monthly-pass',planName:'SdabNovel Monthly Pass',amountCents:200,currency:'USD',priceUsd:'2.00',merchantName:'SdabNovel',channel:'khqrpay',legacy:false,late:false,monitoringGap:false,requestedAmount:null,requestedCurrency:null,settlementAmount:null,settlementCurrency:null,conversionRate:null,qrString:null,qrSvgUrl:null,created:now,updatedAt:now};
    const payloads={
      paid:{...baseOrder,id:'qa_order_paid',orderId:'qa_order_paid',status:'paid',attemptStatus:'paid',providerStatus:'paid',paidAt:now,periodStart:now,periodEnd:now+30*86400000,expiresAt:now+30*86400000,subscription:{active:true,status:'active',startsAt:now,expiresAt:now+30*86400000}},
      waiting:{...baseOrder,id:'qa_order_waiting',orderId:'qa_order_waiting',status:'pending',attemptStatus:'pending',providerStatus:'pending',checkoutUrl:'https://checkout.example.test/qa-wait',expiresAt:now+600000,expiresAtIso:new Date(now+600000).toISOString(),subscription:{active:false,status:'none'}},
      failed:{...baseOrder,id:'qa_order_failed',orderId:'qa_order_failed',status:'pending',attemptStatus:'failed',providerStatus:'failed',expiresAt:now-60000,expiresAtIso:new Date(now-60000).toISOString(),subscription:{active:false,status:'none'}},
      expired:{...baseOrder,id:'qa_order_expired',orderId:'qa_order_expired',status:'pending',attemptStatus:'expired',providerStatus:'expired',expiresAt:now-60000,expiresAtIso:new Date(now-60000).toISOString(),subscription:{active:false,status:'none'}}
    };
    let mockMode={status:200,body:payloads.paid};
    await p.route('**/api/subscription/orders/**',route=>route.fulfill({status:mockMode.status,contentType:'application/json',body:JSON.stringify(mockMode.body)}));
    const setLangStorage=lang=>p.evaluate(l=>localStorage.setItem('sdabnovel-lang',l),lang);
    const expectedEn={paid:"You're all set.",waiting:'Complete your payment',failed:'This payment request expired',expired:'This payment request expired',notfound:'Order not found',signedout:'Sign in to view this payment',invalid:'Payment link incomplete',error:"Couldn't check your payment"};
    for(const state of ['paid','waiting','failed','expired','notfound','signedout','invalid','error']){
      await setLangStorage('km');
      if(state==='notfound')mockMode={status:404,body:{error:'Order not found'}};
      else if(state==='signedout')mockMode={status:401,body:{error:'Sign in first'}};
      else if(state==='error')mockMode={status:503,body:{error:'Service unavailable'}};
      else mockMode={status:200,body:payloads[state]};
      const path=state==='invalid'?'/payment/success':'/payment/success?order=qa_order_'+state;
      await p.goto(origin+path);
      await p.locator('#sxTitle').waitFor({state:'visible'});
      const kmTitle=await p.locator('#sxTitle').innerText();
      assert.match(kmTitle,KHMER,`success page ${state} title localized in Khmer (got: ${kmTitle})`);
      await assertNoRawKeys(p,`Khmer payment ${state}`);
      if(['paid','waiting','failed','expired'].includes(state)){
        assert.match(await p.locator('#sxCard').innerText(),/\$2\.00/,`payment ${state} USD amount unchanged in Khmer`);
      }
      await setLangStorage('en');
      await p.reload();
      await p.locator('#sxTitle').waitFor({state:'visible'});
      const enTitle=await p.locator('#sxTitle').innerText();
      assert.ok(enTitle.includes(expectedEn[state]),`success page ${state} English title expected "${expectedEn[state]}" got "${enTitle}"`);
      await assertNoRawKeys(p,`English payment ${state}`);
      if(['paid','waiting','failed','expired'].includes(state)){
        assert.match(await p.locator('#sxCard').innerText(),/\$2\.00/,`payment ${state} USD amount unchanged in English`);
      }
    }
    await p.unroute('**/api/subscription/orders/**');
    await p.evaluate(()=>{try{localStorage.removeItem('sdabnovel-lang');}catch{}});
    await ctx.close();
  }

  // --- F. Responsive overflow and Khmer glyph clipping across widths/themes/languages ---
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-responsive: '+e.message));
    const clipped=()=>p.evaluate(()=>{
      const khmer=/[\u1780-\u17FF]/;
      const bad=[];
      const skipTags=new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','OPTION','TITLE']);
      for(const el of document.querySelectorAll('body *')){
        if(skipTags.has(el.tagName))continue;
        const txt=el.textContent||'';
        if(!txt||!khmer.test(txt))continue;
        if(el.children.length>0)continue;
        if(el.closest('.sr-only,.skip-link,[hidden],[aria-hidden="true"]'))continue;
        const cs=getComputedStyle(el);
        if(cs.display==='none'||cs.visibility==='hidden'||cs.opacity==='0')continue;
        const r=el.getBoundingClientRect();
        if(r.width<2||r.height<2)continue;
        let inScroller=false;
        for(let a=el.parentElement;a&&a!==document.body;a=a.parentElement){
          const ox=getComputedStyle(a).overflowX;
          if(ox==='auto'||ox==='scroll'){inScroller=true;break;}
        }
        if(!inScroller&&(r.right>window.innerWidth+1||r.left<-1)){
          bad.push({tag:el.tagName,cls:String(el.className).slice(0,40),issue:'outside-viewport',left:Math.round(r.left),right:Math.round(r.right),text:txt.trim().slice(0,24)});
        }
        const ellipsis=cs.textOverflow==='ellipsis'&&cs.whiteSpace==='nowrap';
        const lineClamp=cs.getPropertyValue('-webkit-line-clamp');
        const clamped=!!lineClamp&&lineClamp!=='none';
        if(/hidden|clip/.test(cs.overflowY)&&!ellipsis&&!clamped&&el.scrollHeight>el.clientHeight+2){
          bad.push({tag:el.tagName,cls:String(el.className).slice(0,40),issue:'vertical-clip',sh:el.scrollHeight,ch:el.clientHeight,text:txt.trim().slice(0,24)});
        }
        if(/hidden|clip/.test(cs.overflowX)&&cs.textOverflow!=='ellipsis'&&!clamped&&el.scrollWidth>el.clientWidth+2){
          bad.push({tag:el.tagName,cls:String(el.className).slice(0,40),issue:'horizontal-clip',sw:el.scrollWidth,cw:el.clientWidth,text:txt.trim().slice(0,24)});
        }
      }
      return bad;
    });
    const assertLayout=async label=>{
      const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:window.innerWidth}));
      assert.equal(m.sw<=m.iw+1,true,`horizontal overflow (${label}): document ${m.sw} > viewport ${m.iw}`);
      const bad=await clipped();
      assert.deepEqual(bad,[],`Khmer text clipping (${label}): ${JSON.stringify(bad.slice(0,5))}`);
    };
    for(const lang of ['km','en']){
      for(const theme of ['light','dark']){
        await p.goto(origin+`/?theme=${theme}`);
        await p.locator('#homeSearch').waitFor({state:'visible'});
        await setLangViaSettings(p,lang);
        for(const width of [320,375,390,430,768,1280]){
          await p.setViewportSize({width,height:860});
          await p.locator('#homeSearch').waitFor({state:'visible'});
          await assertLayout(`${lang} ${theme} home ${width}`);
        }
        for(const width of [320,390,1280]){
          await p.setViewportSize({width,height:860});
          await p.locator('#settingsBtn').click();
          await p.locator('#settingsSheet').waitFor({state:'visible'});
          await assertLayout(`${lang} ${theme} settings ${width}`);
          await p.locator('#settingsClose').click();
          await p.locator('#settingsSheet').waitFor({state:'hidden'});
        }
        // Guest play-gate auth modal across widths, themes and both languages.
        for(const width of [320,390,1280]){
          await p.setViewportSize({width,height:860});
          await p.locator('.trend-panel.is-current .trend-cta').click();
          await p.locator('#authSheet').waitFor({state:'visible'});
          await p.waitForTimeout(280);
          await assertLayout(`${lang} ${theme} auth modal ${width}`);
          await p.locator('#authSheetClose').click();
          await p.locator('#authSheet').waitFor({state:'hidden'});
        }
        // Dedicated sign-up modal (name row, helpers, strength meter) must not clip or overflow.
        for(const width of [320,390,1280]){
          await p.setViewportSize({width,height:860});
          await p.locator('.trend-panel.is-current .trend-cta').click();
          await p.locator('#authSheet').waitFor({state:'visible'});
          await p.locator('#authSheetRegister').click();
          await p.locator('#signupSheet').waitFor({state:'visible'});
          await p.locator('#authSheet').waitFor({state:'hidden'});
          await p.locator('#signupPassword').fill('Very-Strong-Pass-2027!');
          await p.waitForTimeout(280);
          await assertLayout(`${lang} ${theme} signup modal ${width}`);
          await p.locator('#signupSheetClose').click();
          await p.locator('#signupSheet').waitFor({state:'hidden'});
        }
        // Guest profile sign-in page uses the same card surface.
        await p.goto(origin+`/?theme=${theme}&view=profile`);
        await p.locator('#profileSignin').waitFor({state:'visible'});
        for(const width of [320,375,390,430,768,1280]){
          await p.setViewportSize({width,height:860});
          await assertLayout(`${lang} ${theme} profile signin ${width}`);
        }
      }
    }
    const emailF=`qa-layout-${Date.now()}@example.test`;
    const reg=await ctx.request.post(origin+'/api/auth/register',{data:{email:emailF,password:'qa-layout-password-12345'},headers:{Origin:origin}});
    assert.equal(reg.status(),201,'layout test account registered');
    for(const theme of ['light','dark']){
      await p.goto(origin+`/?theme=${theme}&view=profile`);
      await p.locator('#libEmail').waitFor({state:'visible'});
      await setLangViaSettings(p,'km');
      await p.waitForFunction(()=>!document.getElementById('profilePassCard')?.classList.contains('is-loading'));
      for(const width of [320,375,390,430,768,1280]){
        await p.setViewportSize({width,height:860});
        await assertLayout(`km ${theme} profile ${width}`);
      }
      for(const width of [320,390,1280]){
        await p.setViewportSize({width,height:860});
        await p.locator('#profilePassBtn').click();
        await p.locator('#passSheet').waitFor({state:'visible'});
        await assertLayout(`km ${theme} pass modal ${width}`);
        await p.locator('#passClose').click();
        await p.locator('#passSheet').waitFor({state:'hidden'});
      }
    }
    await p.goto(origin+'/terms');
    await p.waitForFunction(()=>document.documentElement.lang==='km');
    for(const width of [320,390,1280]){
      await p.setViewportSize({width,height:860});
      await assertLayout(`km legal terms ${width}`);
    }
    await p.setViewportSize({width:390,height:844});
    await p.goto(origin+'/?theme=light&book=lantern-at-dawn');
    await p.locator('#bookDetailTitle').waitFor({state:'visible'});
    await assertLayout('km book drawer 390');
    await p.locator('#drawerRead').click();
    await p.locator('#reader').waitFor({state:'visible'});
    await assertLayout('km reader 390');
    await p.locator('#readerClose').click();
    await p.locator('#reader').waitFor({state:'hidden'});
    await p.locator('#drawerPlay').click();
    await p.locator('#npList [data-ch="1"]').click();
    await p.waitForFunction(()=>{const d=document.getElementById('np');return !!d&&d.open&&!d.classList.contains('is-bar')&&!d.classList.contains('is-morph');},null,{timeout:10000});
    await assertLayout('km player 390');
    await ctx.close();
  }

  // --- G. XSS-safe interpolation + PWA offline i18n/font caching ---
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-xss: '+e.message));
    await p.goto(origin+'/');
    await p.locator('#homeSearch').waitFor({state:'visible'});
    await p.waitForFunction(()=>document.documentElement.lang==='km');
    const payload='<img src=x onerror="window.__qaXss=1"><script>window.__qaXss=2<\/script>';
    await p.locator('#homeSearch').click();
    await p.locator('#searchOverlay').waitFor({state:'visible'});
    await p.locator('#searchInput').fill(payload);
    await p.locator('.search-empty').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>window.__qaXss),undefined,'malicious search input does not execute script');
    assert.equal(await p.locator('#searchResults img[src="x"]').count(),0,'search results do not inject HTML from query');
    assert.match(await p.locator('.search-empty').innerText(),/img/i,'search empty message shows literal query text');
    await p.keyboard.press('Escape');
    await p.locator('#searchOverlay').waitFor({state:'hidden'});
    const xss=await p.evaluate(async()=>{
      const m=await import(location.origin+'/i18n/index.mjs');
      const dict=m.getDictionary('en');
      const paramKey=Object.keys(dict).find(k=>/\{[A-Za-z_][A-Za-z0-9_]*\}/.test(dict[k]));
      if(!paramKey)return {skipped:true};
      const name=/\{([A-Za-z_][A-Za-z0-9_]*)\}/.exec(dict[paramKey])[1];
      const hostile='<img src=x onerror="window.__qaXss=3">';
      const escaped=m.t(paramKey,{[name]:hostile});
      const host=document.createElement('div');
      host.innerHTML=escaped;
      document.body.appendChild(host);
      const result={escaped,hasImg:!!host.querySelector('img'),xss:window.__qaXss,raw:m.tText(paramKey,{[name]:hostile})};
      host.remove();
      return result;
    });
    assert.equal(xss.skipped,undefined,'dictionary must contain a parameterized key for XSS interpolation test');
    assert.equal(/<img\b/i.test(xss.escaped),false,'t() escapes malicious params');
    assert.equal(xss.hasImg,false,'t() output inserted via innerHTML does not create elements');
    assert.equal(xss.xss,undefined,'escaped interpolation cannot execute script');
    assert.ok(xss.raw.includes('<img'),'tText keeps raw text for textContent consumers');
    await ctx.close();
  }
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'allow'});
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push('i18n-pwa: '+e.message));
    await p.goto(origin+'/');
    await p.locator('#homeSearch').waitFor({state:'visible'});
    const cacheInfo=await p.evaluate(async()=>{
      const ready=await Promise.race([
        navigator.serviceWorker.ready.then(r=>r.active?.scriptURL||''),
        new Promise(r=>setTimeout(()=>r(''),8000))
      ]);
      if(!ready)return {ready:false};
      for(let i=0;i<50;i++){
        const names=await caches.keys();
        const name=names.find(n=>n.startsWith('sdabnovel-v'));
        if(name){
          const cache=await caches.open(name);
          const reqs=await cache.keys();
          if(reqs.length>40)return {ready:true,name,urls:reqs.map(r=>new URL(r.url).pathname)};
        }
        await new Promise(r=>setTimeout(r,150));
      }
      return {ready:false};
    });
    assert.equal(cacheInfo.ready,true,'service worker active with populated cache');
    assert.match(cacheInfo.name,/^sdabnovel-v\d+$/);
    for(const asset of ['/i18n/index.mjs','/i18n/locales/en.json','/i18n/locales/km.json','/assets/fonts/noto-sans-khmer-khmer-variable.woff2','/terms.html','/privacy.html','/refund.html','/support.html','/success.html']){
      assert.ok(cacheInfo.urls.includes(asset),`service worker precache contains ${asset} (cache has ${cacheInfo.urls.length} entries)`);
    }
    assert.equal(cacheInfo.urls.some(u=>u.startsWith('/api/')),false,`service worker cache must not contain API responses: ${cacheInfo.urls.filter(u=>u.startsWith('/api/')).join(', ')}`);
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'km');
    await ctx.setOffline(true);
    try{
      await p.reload({waitUntil:'domcontentloaded'});
      await p.locator('#homeSearch').waitFor({state:'visible',timeout:10000});
      assert.equal(await p.evaluate(()=>document.documentElement.lang),'km','offline boot keeps Khmer default');
      assert.match(await p.locator('#appBar').innerText(),KHMER,'offline Khmer UI renders from cache');
      await assertNoRawKeys(p,'offline Khmer home');
      await setLangViaSettings(p,'en');
      assert.equal(await p.locator('#dock [data-view-btn="home"] .dock-label').innerText(),'Home','offline English switch works from cached dictionary');
      await p.goto(origin+'/terms',{waitUntil:'domcontentloaded'});
      await p.locator('body').waitFor({state:'visible'});
      assert.match(await p.locator('body').innerText(),/Terms of Service/i,'offline legal page renders in saved English');
      const backKm=p.locator('[data-lang-toggle="km"], [data-set-lang="km"], [data-lang="km"]').first();
      assert.ok(await backKm.count()>0,'legal page language control available offline');
      await backKm.click();
      await waitLang(p,'km');
      assert.match(await p.locator('body').innerText(),KHMER,'offline legal page switches to Khmer from cache');
      await p.evaluate(()=>{try{localStorage.removeItem('sdabnovel-lang');}catch{}});
    }finally{
      await ctx.setOffline(false);
    }
    await ctx.close();
  }

  assert.deepEqual(errors,[]);
  console.log('PASS: coin wallet UI removed on home/library/profile, responsive search, Monthly Pass profile card (loading/inactive/active/expired/revoked, dark/light tokens, responsive alignment) and checkout modal (dark/light, active/disabled, accordions), payment status page states, registration, saved library, comments, reader, native playback, progress and logout');
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
