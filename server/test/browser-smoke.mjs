// Optional real-browser smoke test. Install Playwright and its Chromium first.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../index.mjs';
const server=createApp({dbPath:':memory:'});
let browser;
try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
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
  // Profile tab opens sign-in for a guest; registering shows the account without any coin card.
  await page.locator('#dock [data-view-btn="profile"]').click();
  await page.locator('#profileSignin').waitFor({state:'visible'});
  await page.locator('#signinEmail').fill('smoke@example.test');
  await page.locator('#signinPassword').fill('smoke-password-12345');
  await page.locator('#registerSubmit').click();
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
    const p2=await ctx2.newPage();
    p2.on('pageerror',error=>errors.push('active: '+error.message));
    await p2.goto(activeOrigin+'/?theme=dark&view=profile');
    await p2.locator('#signinEmail').fill('active@example.test');
    await p2.locator('#signinPassword').fill('smoke-password-12345');
    await p2.locator('#registerSubmit').click();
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
  assert.deepEqual(errors,[]);
  console.log('PASS: coin wallet UI removed on home/library/profile, responsive search, Monthly Pass profile card (loading/inactive/active/expired/revoked, dark/light tokens, responsive alignment) and checkout modal (dark/light, active/disabled, accordions), payment status page states, registration, saved library, comments, reader, native playback, progress and logout');
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
