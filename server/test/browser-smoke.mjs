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
  await page.goto(origin+'/?view=profile');
  await page.locator('#signinEmail').fill('smoke@example.test');
  await page.locator('#signinPassword').fill('smoke-password-12345');
  await page.locator('#registerSubmit').click();
  await page.locator('#libEmail').waitFor({state:'visible'});
  assert.equal(await page.locator('#libEmail').textContent(),'smoke@example.test');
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
  await page.locator('#libSignOut').click();
  await page.locator('#signinEmail').waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  console.log('PASS: registration, saved library, comments, reader, native playback, progress and logout');
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
