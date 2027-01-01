// Optional real-browser smoke test. Install Playwright and its Chromium first.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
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
  await page.goto(origin+'/?view=profile');
  await page.locator('#libEmail').waitFor({state:'visible'});
  assert.equal(await page.locator('#libSaved').textContent(),'1');
  // Monthly Pass only (no coin top-ups or wallet UI), with disabled checkout handled cleanly.
  await page.waitForFunction(()=>document.getElementById('profilePassBadge').textContent==='$2.00 / mo');
  assert.equal(await page.locator('#profilePassBtn').textContent(),'Get Monthly Pass · $2.00');
  await page.locator('#profilePassBtn').click();
  await page.locator('#passSheet').waitFor({state:'visible'});
  await page.locator('#passBody').getByText('$2.00 USD',{exact:true}).first().waitFor();
  await page.getByText('Payments unavailable',{exact:true}).waitFor();
  assert.equal(await page.locator('#passBody').getByRole('link',{name:/top up/i}).count(),0);
  assert.equal(/\bcoins?\b/i.test(await page.locator('#passBody').innerText()),false);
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
  assert.deepEqual(errors,[]);
  console.log('PASS: coin wallet UI removed on home/library/profile, responsive search, Monthly Pass UI, payment status page states, registration, saved library, comments, reader, native playback, progress and logout');
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
