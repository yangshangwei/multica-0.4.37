const { chromium, _electron:electron, expect } = require('@playwright/test');
const { createRequire } = require('node:module');
const { join, resolve, dirname } = require('node:path');
const { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { createHash } = require('node:crypto');
const root=__dirname;
let repo=root;
while(!existsSync(join(repo,'package.json')) || JSON.parse(readFileSync(join(repo,'package.json'),'utf8')).name!=='multica'){
 const parent=dirname(repo);if(parent===repo)throw new Error('Multica checkout not found');repo=parent;
}
const url='http://127.0.0.1:55539/';
const results=[];
const errors=[];
async function settle(page){
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
}
async function inspect(page,name,native){
  const dialog=page.getByRole('dialog');
  const scroll=page.locator('[data-collaboration-drawer-scroll]');
  await expect(dialog).toBeVisible();
  await expect(page.locator('[data-activity-id]')).toHaveCount(9);
  await settle(page);
  await scroll.evaluate(el=>el.scrollTop=0);
  await settle(page);
  const geometry=await scroll.evaluate(el=>({viewport:{width:innerWidth,height:innerHeight},drawer:{width:el.clientWidth,height:el.clientHeight,scrollWidth:el.scrollWidth,scrollHeight:el.scrollHeight},documentOverflow:document.documentElement.scrollWidth>innerWidth+1,overflow:el.scrollWidth>el.clientWidth+1}));
  expect(geometry.documentOverflow).toBe(false);
  expect(geometry.overflow).toBe(false);
  await dialog.screenshot({path:join(root,`${name}.png`)});
  if(native){
    const window=await native.browserWindow(page);
    const png=await window.evaluate(async w=>(await w.webContents.capturePage()).toPNG().toString('base64'));
    writeFileSync(join(root,`${name}-native.png`),Buffer.from(png,'base64'));
    await window.dispose();
  }
  await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
  await settle(page);
  await expect(page.getByRole('button',{name:/^(加载更多|Load more)$/})).toBeInViewport();
  await dialog.screenshot({path:join(root,`${name}-bottom.png`)});
  results.push({name,...geometry,bottomPaginationReachable:true});
  await scroll.evaluate(el=>el.scrollTop=0);
}
async function interactions(page){
  const scope=page.getByRole('region',{name:'操作记录',exact:true});
  await scope.getByRole('button',{name:'交接',exact:true}).click();
  await expect(page.locator('[data-activity-id]')).toHaveCount(3);
  await scope.getByRole('button',{name:'状态',exact:true}).click();
  await expect(page.locator('[data-activity-id]')).toHaveCount(2);
  await scope.getByRole('button',{name:'讨论',exact:true}).focus();
  await page.keyboard.press('Enter');
  await expect(scope.getByRole('button',{name:'讨论',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-activity-id]')).toHaveCount(4);
  await scope.getByRole('button',{name:'全部',exact:true}).click();
  await scope.getByRole('button',{name:'最新在前',exact:true}).click();
  await expect(page.locator('[data-activity-id]').first()).toHaveAttribute('data-activity-id','00000000-0000-4000-8000-000000000018');
  await scope.getByRole('button',{name:'加载更多',exact:true}).click();
  await expect(page.locator('[data-activity-id]')).toHaveCount(10);
  await expect(page.locator('[data-activity-id]').first()).toHaveAttribute('data-activity-id','00000000-0000-4000-8000-000000000030');
  await expect(scope.getByRole('heading',{name:'2026年12月3日',exact:true})).toBeVisible();
  await expect(scope.getByRole('button',{name:'加载更多',exact:true})).toHaveCount(0);
  await scope.getByRole('button',{name:'最早在前',exact:true}).click();
  const fullTime=await page.locator('[data-activity-id] time').first().getAttribute('title');
  expect(fullTime).toContain('21:25:27');
  await scope.getByRole('link',{name:'查看评论',exact:true}).first().click();
  await expect(page.locator('[data-navigation-result]')).toHaveText('/account?view=participating&issue=00000000-0000-4000-8000-000000000001#comment-00000000-0000-4000-8000-000000000002');
  const chosen=scope.getByRole('button',{name:'交接',exact:true});
  await chosen.click();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button',{name:'Open activity',exact:true}).click();
  await expect(chosen).toHaveAttribute('aria-pressed','true');
  results.push({name:'interactions',filterCounts:[3,2,4],keyboard:true,reverseSort:true,pagination:true,fullTime:true,exactCommentDestination:true,retainedFilterOnReopen:true});
}
(async()=>{
 const browser=await chromium.launch();
 for(const [name,query,width,height,touch] of [
  ['paper-wide','?skin=paper',1280,1100,false],
  ['normal-wide','?skin=graphite&locale=en',1280,1000,false],
  ['paper-dark','?skin=paper&theme=dark',1280,1000,false],
  ['narrow-long','?skin=paper&long=1',390,844,true],
 ]){
  const context=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Shanghai',hasTouch:touch});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push({name,error:e.message}));
  await page.goto(url+query,{waitUntil:'networkidle'});
  await inspect(page,name);
  if(name==='paper-wide')await interactions(page);
  if(touch){const heights=await page.locator('[aria-label="筛选操作记录"] button').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().height));expect(heights.every(h=>h>=44)).toBe(true);results.push({name:'coarse-pointer',heights});}
  await context.close();
 }
 await browser.close();
 const profile=mkdtempSync(join(tmpdir(),'timeline-component-electron-'));
 const req=createRequire(join(repo,'apps/desktop/package.json'));
 const env={...process.env,TIMELINE_PREVIEW_PROFILE:profile,TIMELINE_PREVIEW_URL:url+'?skin=paper&theme=dark'};
 delete env.ELECTRON_RUN_AS_NODE;
 let app;
 try{
  app=await electron.launch({executablePath:req('electron'),args:[join(root,'electron-preview.cjs')],env});
  const page=await app.firstWindow();
  page.on('pageerror',e=>errors.push({name:'electron',error:e.message}));
  await page.waitForURL(url+'?skin=paper&theme=dark');
  await inspect(page,'electron-paper-dark',app);
  const window=await app.browserWindow(page);
  await window.evaluate(w=>w.setContentSize(430,900));
  await window.dispose();
  await inspect(page,'electron-narrow',app);
  results.push({name:'native-scope',actualElectron:true,compositorCapture:true,productionMain:false,productionPreload:false});
 }finally{await app?.close();rmSync(profile,{recursive:true,force:true});}
 expect(errors).toEqual([]);
 const sourceHashes={};for(const path of ['packages/views/collaboration/activity.tsx','packages/views/collaboration/activity-event.tsx','packages/views/collaboration/activity-presentation.ts','packages/ui/styles/tokens.css','packages/ui/styles/desktop-skins.css'])sourceHashes[path]=createHash('sha256').update(readFileSync(join(repo,path))).digest('hex');
 writeFileSync(join(root,'browser-results.json'),JSON.stringify({scope:'Actual shared activity component and shared Dialog with synthetic read-only API transport; fixture header matches drawer geometry. Not production shell/API integration.',results,errors,sourceHashes},null,2));
 console.log(JSON.stringify({results,errors},null,2));
})().catch(error=>{writeFileSync(join(root,'browser-failure.txt'),error.stack||String(error));console.error(error);process.exitCode=1;});
