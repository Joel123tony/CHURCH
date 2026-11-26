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
    console.error('PAGE ERROR:', err.toString());
  });
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
  });

  try {
    console.log('=== DESKTOP VIEWPORT (1280x900) ===');
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0', timeout: 20000 });

    await page.waitForSelector('[aria-roledescription="carousel"]', { timeout: 10000 });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 400));

    const desktopDims = await page.evaluate(() => {
      const card = document.querySelector('[aria-roledescription="carousel"] div.overflow-hidden');
      const b = card.getBoundingClientRect();
      const heading = card.querySelector('h4')?.innerText;
      const name = card.querySelector('span.text-slate-900')?.innerText;
      const desc = card.querySelector('p')?.innerText;
      return {
        width: Math.round(b.width),
        height: Math.round(b.height),
        heading,
        name,
        desc
      };
    });
    console.log('Desktop Card Dimensions:', desktopDims);

    console.log('\n=== MOBILE VIEWPORT (412x915) ===');
    await page.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 400));

    const mobileDims = await page.evaluate(() => {
      const card = document.querySelector('[aria-roledescription="carousel"] div.overflow-hidden');
      const b = card.getBoundingClientRect();
      const heading = card.querySelector('h4')?.innerText;
      const name = card.querySelector('span.text-slate-900')?.innerText;
      const desc = card.querySelector('p')?.innerText;
      const footer = card.querySelector('div.border-t')?.innerText.replace(/\n/g, ' ');
      return {
        width: Math.round(b.width),
        height: Math.round(b.height),
        heading,
        name,
        desc,
        footer
      };
    });
    console.log('Mobile Card Dimensions (412x915):', mobileDims);

    // Test navigation in mobile (412x915)
    console.log('\n=== TESTING MOBILE NAVIGATION (412x915) ===');
    const beforeNext = await page.$eval('[aria-roledescription="carousel"] span.text-slate-900', el => el.innerText);
    console.log('Initial slide on mobile:', beforeNext);

    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      const nextBtn = carousel.querySelector('button[aria-label*="Next"]');
      if (nextBtn) nextBtn.click();
    });
    await new Promise(r => setTimeout(r, 600));

    const afterNext = await page.$eval('[aria-roledescription="carousel"] span.text-slate-900', el => el.innerText);
    console.log('After Next click on mobile:', afterNext);

    // Test touch swipe on mobile (412x915)
    console.log('\n=== TESTING TOUCH SWIPE ON MOBILE (412x915) ===');
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      const tStart = new Touch({ identifier: Date.now(), target: carousel, clientX: 340, clientY: 200 });
      const tMove = new Touch({ identifier: Date.now(), target: carousel, clientX: 60, clientY: 200 });
      const tEnd = new Touch({ identifier: Date.now(), target: carousel, clientX: 60, clientY: 200 });

      carousel.dispatchEvent(new TouchEvent('touchstart', {
        touches: [tStart],
        targetTouches: [tStart],
        changedTouches: [tStart],
        bubbles: true
      }));
      carousel.dispatchEvent(new TouchEvent('touchmove', {
        touches: [tMove],
        targetTouches: [tMove],
        changedTouches: [tMove],
        bubbles: true
      }));
      carousel.dispatchEvent(new TouchEvent('touchend', {
        touches: [],
        targetTouches: [],
        changedTouches: [tEnd],
        bubbles: true
      }));
    });
    await new Promise(r => setTimeout(r, 600));

    const afterSwipe = await page.$eval('[aria-roledescription="carousel"] span.text-slate-900', el => el.innerText);
    console.log('After Swipe left on mobile:', afterSwipe);

    // Test Tamil Translation
    console.log('\n=== TESTING TAMIL TRANSLATION ON MOBILE ===');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const taBtn = buttons.find(b => b.innerText.includes('தமிழ்'));
      if (taBtn) taBtn.click();
    });
    await new Promise(r => setTimeout(r, 800));

    const tamilCard = await page.evaluate(() => {
      const card = document.querySelector('[aria-roledescription="carousel"] div.overflow-hidden');
      return {
        heading: card.querySelector('h4')?.innerText,
        name: card.querySelector('span.text-slate-900')?.innerText,
        desc: card.querySelector('p')?.innerText,
        footer: card.querySelector('div.border-t')?.innerText.replace(/\n/g, ' ')
      };
    });
    console.log('Tamil Card on Mobile (412x915):', tamilCard);

    console.log('\nTotal page errors:', pageErrors.length);
  } catch (err) {
    console.error('Test error:', err);
  } finally {
    await browser.close();
  }
})();
