import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  
  const pageErrors = [];
  page.on('pageerror', err => {
    pageErrors.push(err.toString());
    console.log('PAGE ERROR:', err.toString());
  });
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
  });

  try {
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0', timeout: 15000 });

    console.log('=== ENGLISH MODE ===');
    const enHeading = await page.evaluate(() => {
      const el = document.querySelector('.prayer-points-main-heading');
      return el ? el.innerText : null;
    });
    const enTitles = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.prayer-point-title')).map(e => e.innerText);
    });
    console.log('EN Heading:', enHeading);
    console.log('EN Titles (first 3):', enTitles.slice(0, 3));

    console.log('\n=== SWITCHING TO TAMIL ===');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const taBtn = buttons.find(b => b.innerText.includes('தமிழ்'));
      if (taBtn) taBtn.click();
    });

    await new Promise(r => setTimeout(r, 1000));

    const taHeading = await page.evaluate(() => {
      const el = document.querySelector('.prayer-points-main-heading');
      return el ? el.innerText : null;
    });
    const taTitles = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.prayer-point-title')).map(e => e.innerText);
    });
    console.log('TA Heading:', taHeading);
    console.log('TA Titles (first 5):', taTitles.slice(0, 5));

    console.log('\n=== CLICKING FILTER TABS IN TAMIL ===');
    const filterTabs = await page.evaluate(() => {
      const card = document.querySelector('.prayer-points-card');
      if (!card) return [];
      const buttons = Array.from(card.querySelectorAll('button'));
      return buttons.map(b => b.innerText.replace(/\n/g, ' ').trim());
    });
    console.log('Available buttons in card:', filterTabs);

    console.log('\nTotal page errors across interaction:', pageErrors.length);
  } catch (e) {
    console.error('Test error:', e);
  } finally {
    await browser.close();
  }
})();
