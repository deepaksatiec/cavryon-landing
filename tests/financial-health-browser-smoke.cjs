const { chromium } = require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({acceptDownloads:true});
 page.setDefaultTimeout(10000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto('http://127.0.0.1:8765/financial-health.html',{waitUntil:'load'});
 await page.waitForSelector('#sales');
 const sample=await page.locator('#sales').innerText();
 const salesBarLabels=page.locator('#bars .shopify-value');
 const adsBarLabels=page.locator('#bars .ads-value');
 if((await salesBarLabels.count())!==6||(await adsBarLabels.count())!==6)
  throw new Error('Six monthly dollar labels were not rendered for both series');
 if((await salesBarLabels.first().innerText()).charCodeAt(0)!==36||
    (await adsBarLabels.first().innerText()).charCodeAt(0)!==36)
  throw new Error('Dollar amount labels missing currency prefix');
 const exactTooltip=await page.locator('#bars .b').first().getAttribute('title');
 if(!exactTooltip||!exactTooltip.includes('Shopify orders: '))
  throw new Error('Exact dollar hover tooltip missing');
 if(!sample.includes('$'))throw new Error('Initial sample dashboard did not render; errors: '+errors.join(' | '));
 const uploads=[
  ['bank','date,description,amount\n2026-12-01,SHOPIFY PAYOUT,225.00\n2026-12-02,SHIPPING,-55.00','170'],
  ['shopify','created_at,total_price\n2026-12-01,400.00','$400'],
  ['meta','date_start,spend\n2026-12-01,30.00','$30'],
  ['payouts','date,amount\n2026-12-01,225.00','1']
 ];
 for(const [id,csv,expected] of uploads){
  const [chooser]=await Promise.all([
   page.waitForEvent('filechooser'),
   page.locator('label[for="'+id+'"].upload-trigger').click()
  ]);
  await chooser.setFiles({name:id+'.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await page.waitForFunction((id)=>{
   const el=document.getElementById(id+'Result');
   return el && (el.textContent.includes('rows loaded')||el.textContent.includes('Upload failed'));
  },id);
  if((await page.locator('#'+id+'Result').innerText()).includes('Upload failed'))
   throw new Error('Upload parsing failed for '+id+': '+await page.locator('#'+id+'Result').innerText());
  if(id==='bank'&&!((await page.locator('#movement').innerText()).includes(expected)))throw new Error('Bank upload failed: '+await page.locator('#status').innerText());
  if(id==='shopify'&&!((await page.locator('#sales').innerText()).includes(expected)))throw new Error('Shopify upload failed');
  if(id==='meta'&&!((await page.locator('#adspend').innerText()).includes(expected)))throw new Error('Meta upload failed');
  if(!(await page.locator('#'+id+'Result').innerText()).includes('rows loaded'))throw new Error('Upload success feedback missing for '+id);
 }
 const matched=await page.locator('#matched').innerText();
 if(matched!=='1')throw new Error('Shopify payout-to-bank upload failed; matched '+matched);
 // Stub PDF.js only to exercise the browser's event-handling and user confirmation.
 await page.evaluate(()=>{
  window.pdfjsLib={
   GlobalWorkerOptions:{},
   getDocument:()=>({promise:Promise.resolve({
    numPages:1,
    getPage:async()=>({getTextContent:async()=>({items:[
     {str:'12/08/2026 Facebook ••2572 42.00 1500.00',transform:[1,0,0,1,10,90]}
    ]})})
   })})
  };
 });
 const [pdfChooser]=await Promise.all([
   page.waitForEvent('filechooser'),
   page.locator('label[for="bankPdf"].upload-trigger').click()
 ]);
 await pdfChooser.setFiles({name:'sample.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test stub')});
 await page.waitForFunction(()=>document.getElementById('pdfReview').hidden===false);
 const rows=await page.locator('#pdfRows tr').count();
 if(rows!==1)throw new Error('PDF upload did not render review row');
 const picker=page.locator('#pdfRows tr:first-child select');
 if(!(await picker.count()))throw new Error('PDF monetary choices were not shown');
 await picker.selectOption('-42');
 const signed=await page.locator('#pdfRows tr:first-child input[type=number]').inputValue();
 if(signed!=='-42')throw new Error('Amount choice did not populate the signed amount');
 await page.locator('#confirmPdf').click();
 if(!(await page.locator('#status').innerText()).includes('Imported 1'))throw new Error('PDF review confirmation failed');
 if(errors.length)throw new Error('Browser page errors: '+errors.join(' | '));
 await browser.close();
 console.log('Financial Health browser smoke: CSV uploads, PDF review, and calculations PASS');
})().catch(e=>{console.error(e);process.exit(1);});
)||
    !(await adsBarLabels.first().innerText()).startsWith('
 if(!sample.includes('$'))throw new Error('Initial sample dashboard did not render; errors: '+errors.join(' | '));
 const uploads=[
  ['bank','date,description,amount\n2026-12-01,SHOPIFY PAYOUT,225.00\n2026-12-02,SHIPPING,-55.00','170'],
  ['shopify','created_at,total_price\n2026-12-01,400.00','$400'],
  ['meta','date_start,spend\n2026-12-01,30.00','$30'],
  ['payouts','date,amount\n2026-12-01,225.00','1']
 ];
 for(const [id,csv,expected] of uploads){
  const [chooser]=await Promise.all([
   page.waitForEvent('filechooser'),
   page.locator('label[for="'+id+'"].upload-trigger').click()
  ]);
  await chooser.setFiles({name:id+'.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await page.waitForFunction((id)=>{
   const el=document.getElementById(id+'Result');
   return el && (el.textContent.includes('rows loaded')||el.textContent.includes('Upload failed'));
  },id);
  if((await page.locator('#'+id+'Result').innerText()).includes('Upload failed'))
   throw new Error('Upload parsing failed for '+id+': '+await page.locator('#'+id+'Result').innerText());
  if(id==='bank'&&!((await page.locator('#movement').innerText()).includes(expected)))throw new Error('Bank upload failed: '+await page.locator('#status').innerText());
  if(id==='shopify'&&!((await page.locator('#sales').innerText()).includes(expected)))throw new Error('Shopify upload failed');
  if(id==='meta'&&!((await page.locator('#adspend').innerText()).includes(expected)))throw new Error('Meta upload failed');
  if(!(await page.locator('#'+id+'Result').innerText()).includes('rows loaded'))throw new Error('Upload success feedback missing for '+id);
 }
 const matched=await page.locator('#matched').innerText();
 if(matched!=='1')throw new Error('Shopify payout-to-bank upload failed; matched '+matched);
 // Stub PDF.js only to exercise the browser's event-handling and user confirmation.
 await page.evaluate(()=>{
  window.pdfjsLib={
   GlobalWorkerOptions:{},
   getDocument:()=>({promise:Promise.resolve({
    numPages:1,
    getPage:async()=>({getTextContent:async()=>({items:[
     {str:'12/08/2026 Facebook ••2572 42.00 1500.00',transform:[1,0,0,1,10,90]}
    ]})})
   })})
  };
 });
 const [pdfChooser]=await Promise.all([
   page.waitForEvent('filechooser'),
   page.locator('label[for="bankPdf"].upload-trigger').click()
 ]);
 await pdfChooser.setFiles({name:'sample.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test stub')});
 await page.waitForFunction(()=>document.getElementById('pdfReview').hidden===false);
 const rows=await page.locator('#pdfRows tr').count();
 if(rows!==1)throw new Error('PDF upload did not render review row');
 const picker=page.locator('#pdfRows tr:first-child select');
 if(!(await picker.count()))throw new Error('PDF monetary choices were not shown');
 await picker.selectOption('-42');
 const signed=await page.locator('#pdfRows tr:first-child input[type=number]').inputValue();
 if(signed!=='-42')throw new Error('Amount choice did not populate the signed amount');
 await page.locator('#confirmPdf').click();
 if(!(await page.locator('#status').innerText()).includes('Imported 1'))throw new Error('PDF review confirmation failed');
 if(errors.length)throw new Error('Browser page errors: '+errors.join(' | '));
 await browser.close();
 console.log('Financial Health browser smoke: CSV uploads, PDF review, and calculations PASS');
})().catch(e=>{console.error(e);process.exit(1);});
))
  throw new Error('Dollar labels are missing currency formatting');
 const exactTooltip=await page.locator('#bars .b').first().getAttribute('title');
 if(!exactTooltip||!exactTooltip.includes('Shopify orders: $11,000'))
  throw new Error('Exact dollar hover tooltip missing: '+exactTooltip);
 if(!sample.includes('$'))throw new Error('Initial sample dashboard did not render; errors: '+errors.join(' | '));
 const uploads=[
  ['bank','date,description,amount\n2026-12-01,SHOPIFY PAYOUT,225.00\n2026-12-02,SHIPPING,-55.00','170'],
  ['shopify','created_at,total_price\n2026-12-01,400.00','$400'],
  ['meta','date_start,spend\n2026-12-01,30.00','$30'],
  ['payouts','date,amount\n2026-12-01,225.00','1']
 ];
 for(const [id,csv,expected] of uploads){
  const [chooser]=await Promise.all([
   page.waitForEvent('filechooser'),
   page.locator('label[for="'+id+'"].upload-trigger').click()
  ]);
  await chooser.setFiles({name:id+'.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await page.waitForFunction((id)=>{
   const el=document.getElementById(id+'Result');
   return el && (el.textContent.includes('rows loaded')||el.textContent.includes('Upload failed'));
  },id);
  if((await page.locator('#'+id+'Result').innerText()).includes('Upload failed'))
   throw new Error('Upload parsing failed for '+id+': '+await page.locator('#'+id+'Result').innerText());
  if(id==='bank'&&!((await page.locator('#movement').innerText()).includes(expected)))throw new Error('Bank upload failed: '+await page.locator('#status').innerText());
  if(id==='shopify'&&!((await page.locator('#sales').innerText()).includes(expected)))throw new Error('Shopify upload failed');
  if(id==='meta'&&!((await page.locator('#adspend').innerText()).includes(expected)))throw new Error('Meta upload failed');
  if(!(await page.locator('#'+id+'Result').innerText()).includes('rows loaded'))throw new Error('Upload success feedback missing for '+id);
 }
 const matched=await page.locator('#matched').innerText();
 if(matched!=='1')throw new Error('Shopify payout-to-bank upload failed; matched '+matched);
 // Stub PDF.js only to exercise the browser's event-handling and user confirmation.
 await page.evaluate(()=>{
  window.pdfjsLib={
   GlobalWorkerOptions:{},
   getDocument:()=>({promise:Promise.resolve({
    numPages:1,
    getPage:async()=>({getTextContent:async()=>({items:[
     {str:'12/08/2026 Facebook ••2572 42.00 1500.00',transform:[1,0,0,1,10,90]}
    ]})})
   })})
  };
 });
 const [pdfChooser]=await Promise.all([
   page.waitForEvent('filechooser'),
   page.locator('label[for="bankPdf"].upload-trigger').click()
 ]);
 await pdfChooser.setFiles({name:'sample.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test stub')});
 await page.waitForFunction(()=>document.getElementById('pdfReview').hidden===false);
 const rows=await page.locator('#pdfRows tr').count();
 if(rows!==1)throw new Error('PDF upload did not render review row');
 const picker=page.locator('#pdfRows tr:first-child select');
 if(!(await picker.count()))throw new Error('PDF monetary choices were not shown');
 await picker.selectOption('-42');
 const signed=await page.locator('#pdfRows tr:first-child input[type=number]').inputValue();
 if(signed!=='-42')throw new Error('Amount choice did not populate the signed amount');
 await page.locator('#confirmPdf').click();
 if(!(await page.locator('#status').innerText()).includes('Imported 1'))throw new Error('PDF review confirmation failed');
 if(errors.length)throw new Error('Browser page errors: '+errors.join(' | '));
 await browser.close();
 console.log('Financial Health browser smoke: CSV uploads, PDF review, and calculations PASS');
})().catch(e=>{console.error(e);process.exit(1);});
