const { chromium } = require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({acceptDownloads:true});
 const page=await context.newPage();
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
   return el && (el.textContent.includes('rows loaded')||el.textContent.includes('payout(s) imported')||el.textContent.includes('Upload failed'));
  },id);
  if((await page.locator('#'+id+'Result').innerText()).includes('Upload failed'))
   throw new Error('Upload parsing failed for '+id+': '+await page.locator('#'+id+'Result').innerText());
  if(id==='bank'){
    if((await page.locator('#sales').innerText())!=='Not uploaded'||(await page.locator('#adspend').innerText())!=='Not uploaded')
     throw new Error('Sample Shopify/Meta data leaked after real bank import');
    if((await page.locator('#cash').innerText())!=='Not provided')
     throw new Error('Default sample cash was not cleared');
    if((await page.locator('#bars .shopify-value').count())!==0)
     throw new Error('Sample chart bars remain visible after real import');
  }
  if(id==='bank'){
    if((await page.locator('#bankDeposits').innerText())!=='$225.00')throw new Error('Bank deposit KPI missing');
    if((await page.locator('#bankWithdrawals').innerText())!=='-$55.00')throw new Error('Bank withdrawals KPI missing');
    if((await page.locator('#bankNet').innerText())!=='$170.00')throw new Error('Bank net cash flow wrong');
    if((await page.locator('#bankCashChart .bank-month:not(.missing)').count())!==1)throw new Error('Cash chart should have exactly one observed month');
    if((await page.locator('#bankClosing').innerText())!=='Not verified')throw new Error('CSV bank closing balance falsely marked verified');
    if(!(await page.locator('#cashBreakdownTotals').innerText()).includes('Shopify-labeled deposits (1)'))
      throw new Error('Shopify deposit category missing in cash breakdown');
    if(!(await page.locator('#cashBreakdownTotals').innerText()).includes('Other / unclassified withdrawals (1)'))
      throw new Error('Unclassified bank debit missing in cash breakdown');
    await page.locator('#cashBreakdownTotals').getByRole('button',{name:/Show Shopify-labeled deposits/}).click();
    if(!(await page.locator('#cashBreakdownTransactions').innerText()).includes('SHOPIFY PAYOUT'))
      throw new Error('Cash breakdown failed to show original source transactions');
    const [cashDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#cashBreakdownExport').click()]);
    if(!cashDownload.suggestedFilename().includes('cash-breakdown-2026-12'))
      throw new Error('Cash breakdown export file missing');
    if((await page.locator('#bankCashChart .bank-bar-segment').count())!==2)
      throw new Error('Expected two segmented bank chart categories');
    await page.locator('#cashBreakdownTotals').getByRole('button',{name:/Show Other \/ unclassified withdrawals/}).click();
    await page.locator('#cashBreakdownTransactions input[aria-label^="Custom category for"]').fill('Shipping');
    await page.locator('#cashBreakdownTransactions input[type=checkbox]').check();
    await page.locator('#cashBreakdownTransactions button[aria-label^="Save custom category"]').click();
    if(!(await page.locator('#cashBreakdownTotals').innerText()).includes('Shipping (custom) (1)'))
      throw new Error('Custom cash category not shown in withdrawal summary');
    if((await page.locator('#bankWithdrawals').innerText())!=='-$55.00')
      throw new Error('Custom classification changed original bank withdrawal amount');
    const secondTab=await page.context().newPage();
    await secondTab.goto('http://127.0.0.1:8765/financial-health.html',{waitUntil:'load'});
    await secondTab.locator('#bank').setInputFiles({
      name:'same-bank.csv',mimeType:'text/csv',
      buffer:Buffer.from('date,description,amount\n2026-12-01,SHOPIFY PAYOUT,225.00\n2026-12-02,SHIPPING,-55.00')
    });
    await secondTab.waitForFunction(()=>document.getElementById('bankWithdrawals').textContent.includes('55.00'));
    if(!(await secondTab.locator('#cashBreakdownTotals').innerText()).includes('Shipping (custom) (1)'))
      throw new Error('Remembered custom rule not restored from this browser');
    await secondTab.close();

  }
  if(id==='shopify'&&(await page.locator('#adspend').innerText())!=='Not uploaded')
   throw new Error('Sample Meta spending leaked into real Shopify data');
  if(id==='bank'&&!((await page.locator('#movement').innerText()).includes(expected)))throw new Error('Bank upload failed: '+await page.locator('#status').innerText());
  if(id==='shopify'&&!((await page.locator('#sales').innerText()).includes(expected)))throw new Error('Shopify upload failed');
  if(id==='meta'&&!((await page.locator('#adspend').innerText()).includes(expected)))throw new Error('Meta upload failed');
  if(!(await page.locator('#'+id+'Result').innerText()).includes(id==='payouts'?'payout(s) imported':'rows loaded'))throw new Error('Upload success feedback missing for '+id);
 }
 const matched=await page.locator('#matched').innerText();
 if(matched!=='1')throw new Error('Shopify payout-to-bank upload failed; matched '+matched);
 if(!(await page.locator('#monthlyReview').isVisible()))throw new Error('Monthly review panel is hidden');
 const months=await page.locator('#reviewMonth option').allTextContents();
 if(!months.includes('2026-12'))throw new Error('Uploaded month missing from review picker');
 await page.locator('#reviewMonth').selectOption('2026-12');
 if(!(await page.locator('#reviewSourceStatus').innerText()).includes('Review 2026-12'))
  throw new Error('Monthly review date did not update');
 if(!(await page.locator('#reviewMetrics').innerText()).includes('Net bank cash movement'))
  throw new Error('Monthly review cash metric missing');
 if(!(await page.locator('#reviewFindings').innerText()).includes('Next action:'))
  throw new Error('Monthly review lacks actionable findings');

 if(!(await page.locator('#reconWorkbench').isVisible()))throw new Error('Detailed reconciliation workbench not visible');
 if((await page.locator('#reconRows tr').count())!==1)throw new Error('Workbench did not show the matched payout row');
 if(!(await page.locator('#reconRows').innerText()).includes('Matched'))throw new Error('Match evidence missing from workbench');
 await page.locator('#reconStatus').selectOption('unmatched');
 if((await page.locator('#reconRows tr').count())!==0)throw new Error('Unmatched filter did not remove matched rows');
 await page.locator('#reconStatus').selectOption('all');
 if(!(await page.locator('#reconFilteredSummary').innerText()).includes('1 matched'))throw new Error('Filtered summary incorrect');
 
 // Shopify payout CSV aliases should import without a manual rename.
 await page.locator('#payouts').setInputFiles({
   name:'payout-net-alias.csv',mimeType:'text/csv',
   buffer:Buffer.from('Payout Date,Net Payout Amount,Payout ID\n2026-12-01,225.00,123')
 });
 await page.waitForFunction(()=>document.getElementById('payoutsResult').textContent.includes('payout(s) imported'));
 if((await page.locator('#matched').innerText())!=='1')
  throw new Error('Net payout alias import did not reconcile with bank');
 // Unknown but valid headers must trigger explicit user column review.
 await page.locator('#payouts').setInputFiles({
   name:'settlement-export.csv',mimeType:'text/csv',
   buffer:Buffer.from('Disbursement Date,Settlement Value\n2026-12-01,225.00')
 });
 await page.waitForFunction(()=>document.getElementById('payoutMapping').hidden===false);
 await page.locator('#payoutDateColumn').selectOption('disbursementdate');
 await page.locator('#payoutAmountColumn').selectOption('settlementvalue');
 await page.locator('#confirmPayoutMapping').click();
 if((await page.locator('#matched').innerText())!=='1')
  throw new Error('Confirmed payout mapping did not reconcile');
 if(await page.locator('#payoutMapping').isVisible())
  throw new Error('Payout mapping review did not close after confirmation');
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
 if(!(await page.locator('#status').innerText()).includes('Imported 1'))throw new Error('PDF review confirmation failed: '+await page.locator('#pdfStatus').innerText()+'; status='+await page.locator('#status').innerText()+'; errors='+errors.join(' | '));
 // Verify a complete two-page Mercury statement through the actual PDF review UI.
 await page.evaluate(()=>{
  const cover=['Mercury November 2026 statement','Beginning Balance $100.00',
   'Total withdrawals −$40.00','Total deposits $50.00','Statement balance $110.00'];
  const ledger=['Nov 01 Shopify ACH In $50.00 $150.00','Nov 02 Facebook ••4460 −$40.00 $110.00'];
  window.pdfjsLib.getDocument=()=>({promise:Promise.resolve({
   numPages:2,
   getPage:async p=>({getTextContent:async()=>({items:(p===1?cover:ledger).map((str,i)=>({
    str,transform:[1,0,0,1,10,500-i*25]
   }))})})
  })});
 });
 const [mercuryChooser]=await Promise.all([
  page.waitForEvent('filechooser'),page.locator('label[for="bankPdf"].upload-trigger').click()
 ]);
 await mercuryChooser.setFiles({name:'verified-mercury.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 synthetic')});
 await page.waitForFunction(()=>document.getElementById('bankValidation').textContent.includes('MERCURY VERIFIED'));
 if((await page.locator('#pdfReview').isVisible()))throw new Error('Fully verified Mercury PDF still requires a manual confirm action');
 await page.waitForFunction(()=>document.getElementById('bankPdfResult').textContent.includes('verified month(s) imported'));
 if(!(await page.locator('#bankPdfResult').innerText()).includes('verified month(s) imported'))
  throw new Error('Mercury auto-import message is missing');
 if(!(await page.locator('#bankLoaded').innerText()).includes('Mercury: 1 verified month(s)'))
  throw new Error('Mercury source status did not update');
 if(!(await page.locator('#bankValidation').innerText()).includes('MERCURY VERIFIED'))
  throw new Error('Mercury verification result missing from dashboard');
 if((await page.locator('#cash').innerText())!=='$110.00')
  throw new Error('Verified closing balance not reflected in cash card');
 if((await page.locator('#movement').innerText())!=='$10.00')
  throw new Error('Verified bank net movement incorrect');
 if((await page.locator('#bankDeposits').innerText())!=='$50.00')
  throw new Error('Verified Mercury deposit chart total incorrect');
 if((await page.locator('#bankWithdrawals').innerText())!=='-$40.00')
  throw new Error('Verified Mercury withdrawal chart total incorrect');
 if((await page.locator('#bankClosing').innerText())!=='$110.00')
  throw new Error('Verified Mercury closing balance card incorrect');
 if(!(await page.locator('#bankCashNote').innerText()).includes('Displayed 1 verified Mercury month'))
  throw new Error('Bank cash chart verification status missing');

 // Source evidence must show the original Mercury Facebook debit and support draft review.
 await page.locator('#reviewMonth').selectOption('2026-11');
 const marketing=page.locator('#reviewFindings .review-finding').filter({hasText:'Review Facebook-labeled bank charges'});
 if((await marketing.count())!==1)throw new Error('Facebook finding was not rendered');
 const openCase=marketing.getByRole('button',{name:/Open investigation/});
 await openCase.click();
 if(!(await marketing.locator('.review-case-panel').isVisible()))
  throw new Error('Clicking a financial finding did not open its investigation');
 if(!(await marketing.locator('details.review-evidence').evaluate(e=>e.open)))
  throw new Error('Investigation failed to open original transaction evidence');
 await marketing.locator('.review-case-panel').getByRole('button',{name:'Close investigation'}).click();
 if(!(await marketing.locator('.case-feedback').innerText()).includes('Assign an owner'))
  throw new Error('Investigation closed without an assigned owner');

 if((await marketing.locator('tbody tr').count())!==1)
  throw new Error('Expected original Facebook transaction behind monthly finding');
 if(!(await marketing.locator('tbody tr').innerText()).includes('-$40.00'))
  throw new Error('Source bank debit amount missing from evidence');
 await marketing.locator('tbody select').selectOption('Advertising charge — confirm invoice');
 await marketing.locator('tbody input[type=text]').fill('Check Meta invoice');
 await marketing.locator('tbody input[type=text]').press('Tab');
 await marketing.locator('tbody input[type=checkbox]').check();
 await marketing.locator('input[aria-label^="Investigation owner"]').fill('Mayrake Founder');
 await marketing.locator('textarea[aria-label^="Resolution and supporting evidence"]').fill('Meta billing invoice reviewed; draft classification only');
 await marketing.locator('.review-case-panel').getByRole('button',{name:'Mark in review'}).click();
 await marketing.locator('.review-case-panel').getByRole('button',{name:'Close investigation'}).click();
 if(!(await marketing.locator('.review-case-status').innerText()).includes('closed'))
  throw new Error('Reviewed evidence did not permit session-only investigation closure');
 if(!(await marketing.locator('.case-history').innerText()).includes('in-review → closed'))
  throw new Error('Investigation status decision history missing');
 if(!(await marketing.locator('.review-evidence-summary').innerText()).includes('1 reviewed this session'))
  throw new Error('Reviewed evidence count did not update');
 if((await page.locator('#bankWithdrawals').innerText())!=='-$40.00')
  throw new Error('Review classification mutated the bank total');
 // Pilot scorecard measures actual elapsed review and never assumes time savings.
 await page.locator('#reviewMonth').selectOption('2026-11');
 await page.locator('#pilotStart').click();
 if(!(await page.locator('#pilotSummary').innerText()).includes('Timer running'))
   throw new Error('Pilot timer did not start');
 await page.locator('#pilotStop').click();
 if(!(await page.locator('#pilotSummary').innerText()).includes('No measured comparison yet'))
   throw new Error('Pilot invented time savings without a baseline');
 await page.locator('#pilotBaseline').fill('20');
 await page.locator('#pilotBaseline').press('Tab');
 if(!(await page.locator('#pilotSummary').innerText()).includes('Measured difference'))
   throw new Error('Measured pilot baseline did not appear in report');
 const [scorecardDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#pilotExport').click()]);
 if(!scorecardDownload.suggestedFilename().includes('pilot-scorecard'))
   throw new Error('Pilot scorecard CSV download failed');
 // Export a portable review backup and import suggestions without changing bank figures.
 const [reviewBackup]=await Promise.all([page.waitForEvent('download'),page.locator('#reviewBackupExport').click()]);
 const fs=require('node:fs');
 const backup=fs.readFileSync(await reviewBackup.path());
 if(!backup.toString().includes('cavryon-review-memory'))throw new Error('Review backup export format invalid');
 if(!backup.toString().includes('"customCash"')||!backup.toString().includes('Shipping'))
  throw new Error('Custom category or recurring rule missing from review backup');
 await page.locator('#reviewBackupInput').setInputFiles({
  name:'saved-review.json',mimeType:'application/json',buffer:backup
 });
 await page.waitForFunction(()=>document.getElementById('reviewMemoryMessage').textContent.includes('Loaded ')||document.getElementById('reviewMemoryMessage').textContent.includes('rejected:'));
 if(!(await page.locator('#reviewMemoryMessage').innerText()).includes('prior evidence decision(s)'))
  throw new Error('Backup restore did not load prior evidence suggestions: '+await page.locator('#reviewMemoryMessage').innerText());
 const restoredFinding=page.locator('#reviewFindings .review-finding').filter({hasText:'Review Facebook-labeled bank charges'});
 await restoredFinding.locator('details summary').click();
 if(!(await restoredFinding.locator('.reuse-suggestion').innerText()).includes('Apply as draft'))
  throw new Error('Restored classification suggestion missing');
 if((await page.locator('#bankWithdrawals').innerText())!=='-$40.00')
  throw new Error('Review backup altered original bank transaction totals');
 // Upload multiple statements at once: Nov duplicate and Dec new.
 await page.evaluate(()=>{
   window.pdfjsLib.getDocument=({data})=>{
     const isNov=new TextDecoder().decode(data).includes('NOV');
     const cover=isNov?[
       'Mercury November 2026 statement','Beginning Balance $100.00',
       'Total withdrawals −$40.00','Total deposits $50.00','Statement balance $110.00'
     ]:[
       'Mercury December 2026 statement','Beginning Balance $110.00',
       'Total withdrawals −$20.00','Total deposits $100.00','Statement balance $190.00'
     ];
     const ledger=isNov?[
       'Nov 01 Shopify ACH In $50.00 $150.00','Nov 02 Facebook −$40.00 $110.00'
     ]:[
       'Dec 01 Shopify ACH In $100.00 $210.00','Dec 02 Facebook −$20.00 $190.00'
     ];
     return {promise:Promise.resolve({numPages:2,
       getPage:async p=>({getTextContent:async()=>({items:(p===1?cover:ledger).map((str,i)=>({
         str,transform:[1,0,0,1,10,500-i*25]
       }))})})
     })};
   };
 });
 const [batchChooser]=await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('label[for="bankPdf"].upload-trigger').click()
 ]);
 await batchChooser.setFiles([
   {name:'november-repeat.pdf',mimeType:'application/pdf',buffer:Buffer.from('NOV TEST')},
   {name:'december-new.pdf',mimeType:'application/pdf',buffer:Buffer.from('DEC TEST')}
 ]);
 await page.waitForFunction(()=>document.getElementById('bankLoaded').textContent.includes('2 verified month(s)'));
 if(!(await page.locator('#bankBatchReport').innerText()).includes('already loaded'))
   throw new Error('Duplicate Mercury month was not reported');
 if((await page.locator('#bankDeposits').innerText())!=='$150.00')
   throw new Error('Two-month bank deposits not aggregated correctly');
 if((await page.locator('#bankWithdrawals').innerText())!=='-$60.00')
   throw new Error('Two-month bank withdrawals not aggregated correctly');
 if((await page.locator('#bankClosing').innerText())!=='$190.00')
   throw new Error('Most recent verified closing balance not displayed');
 if((await page.locator('#bankCashChart .bank-month:not(.missing)').count())!==2)
   throw new Error('Expected two distinct observed Mercury months');
 // Bank chart must follow bank dates, even when the Shopify feed runs later.
 await page.locator('#shopify').setInputFiles({
  name:'december-orders.csv',mimeType:'text/csv',
  buffer:Buffer.from('created_at,total_price\n2026-12-14,500.00')
 });
 await page.waitForFunction(()=>document.getElementById('sales').textContent.includes('$500'));
 const bankMonths=await page.locator('#bankCashChart .bank-month-title').allInnerTexts();
 if(bankMonths.at(-1)!=='2026-12')throw new Error('Latest bank month was not December after verified December import');
 if(!(await page.locator('#bankValidation').innerText()).includes('2026-11 to 2026-12'))
  throw new Error('Bank verification period label is not aligned to imported bank months');
 if(errors.length)throw new Error('Browser page errors: '+errors.join(' | '));
 await browser.close();
 console.log('Financial Health browser smoke: CSV uploads, PDF review, and calculations PASS');
})().catch(e=>{console.error(e);process.exit(1);});
