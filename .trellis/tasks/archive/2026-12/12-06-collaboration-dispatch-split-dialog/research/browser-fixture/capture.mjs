import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const out = new URL('../../../output/playwright/collaboration-conversion-a/',import.meta.url).pathname;
const base=process.env.CONVERSION_QA_URL ?? 'http://127.0.0.1:18749';
const browser=await chromium.launch(); const reports=[];
const copy={en:{prepare:'Prepare shared materials',dispatch:'Confirm and dispatch',optional:'Dates and labels',recipient:'Recipient',success:'Dispatched as collaboration',close:'Close'},'zh-Hans':{prepare:'准备共享资料',dispatch:'确认并派发',optional:'日期与标签',recipient:'接收人',success:'已派为协作',close:'关闭'}};
async function geometry(page){return page.evaluate(()=>{
 const box = element => {const r=element.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scrollWidth:element.scrollWidth,clientWidth:element.clientWidth,scrollHeight:element.scrollHeight,clientHeight:element.clientHeight};};
 const dialog=document.querySelector('[role=dialog]');const footer=dialog.querySelector('footer');
 return {dialog:box(dialog),footer:box(footer),pageOverflow:document.documentElement.scrollWidth>innerWidth,dialogOverflow:dialog.scrollWidth>dialog.clientWidth,footerInside:footer.getBoundingClientRect().bottom<=innerHeight&&footer.getBoundingClientRect().top>=0,visibleDetails:[...dialog.querySelectorAll('details')].map(e=>({name:e.querySelector('summary').textContent,open:e.open})),touchTargets:[...footer.querySelectorAll('button')].map(e=>({name:e.textContent,...box(e)}))};
});}
try{
 for(const spec of [{name:'zh-desktop',locale:'zh-Hans',width:1280,height:900},{name:'zh-narrow',locale:'zh-Hans',width:390,height:844,touch:true},{name:'en-small',locale:'en',width:320,height:568,touch:true},{name:'en-dark',locale:'en',width:1280,height:900,theme:'dark'},{name:'zh-long',locale:'zh-Hans',width:1024,height:768,populated:true,long:true}]){
  const ctx=await browser.newContext({viewport:{width:spec.width,height:spec.height},hasTouch:!!spec.touch,isMobile:!!spec.touch});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const params=new URLSearchParams({locale:spec.locale,theme:spec.theme??'light',...(spec.populated?{populated:'1'}:{}),...(spec.long?{long:'1'}:{})});
  await page.goto(`${base}/?${params}`);await expect(page.getByRole('button',{name:copy[spec.locale].prepare,exact:true})).toBeEnabled();await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:`${out}${spec.name}.png`,animations:'disabled'});const before=await geometry(page);
  expect(before.pageOverflow).toBe(false);expect(before.dialogOverflow).toBe(false);expect(before.footerInside).toBe(true);
  if(spec.touch) for(const target of before.touchTargets) expect(target.height).toBeGreaterThanOrEqual(44);
  if(spec.name==='zh-desktop'){
   await page.getByRole('button',{name:copy[spec.locale].recipient,exact:true}).click();await page.getByRole('option',{name:/林研/}).click();
   await page.locator('summary').filter({hasText:copy[spec.locale].optional}).click();await page.getByLabel('开始日期',{exact:true}).fill('2026-12-08');await page.getByLabel('截止日期',{exact:true}).fill('2026-12-11');
  }
  await page.getByRole('button',{name:copy[spec.locale].prepare,exact:true}).click();await expect(page.getByRole('checkbox')).toBeEnabled();await expect(page.getByRole('button',{name:copy[spec.locale].dispatch,exact:true})).toBeDisabled();
  await page.getByRole('checkbox').scrollIntoViewIfNeeded();await page.screenshot({path:`${out}${spec.name}-confirm.png`,animations:'disabled'});
  const prepared=await geometry(page);expect(prepared.footerInside).toBe(true);expect(prepared.dialogOverflow).toBe(false);
  if(spec.name==='zh-desktop'){
   await page.getByRole('checkbox').check();await page.getByRole('button',{name:copy[spec.locale].dispatch,exact:true}).click();await expect(page.getByText(copy[spec.locale].success,{exact:true})).toBeVisible();
   const commits=await page.evaluate(()=>window.__qa.calls.filter(c=>c.path.endsWith('/collaboration-conversion')&&c.method==='POST'));
   expect(commits).toHaveLength(1);const body=JSON.parse(commits[0].body);expect(body.handler_user_id).toBe('00000000-0000-4000-8000-000000000008');expect(body.acceptance_fields.start_date).toBe('2026-12-08');
   await page.getByRole('button',{name:copy[spec.locale].close,exact:true}).click();await expect(page.getByRole('dialog')).toBeHidden();
  }
  if(spec.name==='en-dark'){
   await page.getByRole('checkbox').check();await page.evaluate(async()=>{window.__qa.stale=true;await window.__qa.client.invalidateQueries();});
   await expect(page.getByRole('button',{name:copy[spec.locale].dispatch,exact:true}).and(page.locator(':enabled'))).toHaveCount(0);
   await page.evaluate(async()=>{window.__qa.denied=true;await window.__qa.client.invalidateQueries();});
   await expect(page.getByText('Improve the first-use experience for the collaboration dispatch dialog',{exact:true})).toHaveCount(0);
  }
  expect(errors).toEqual([]);reports.push({...spec,before,prepared,errors});await ctx.close();
 }
 fs.writeFileSync(`${out}verification.json`,JSON.stringify(reports,null,2));console.log(JSON.stringify(reports,null,2));
}finally{await browser.close();}
