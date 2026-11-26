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
    // 1. DESKTOP VIEWPORT (1280 x 900)
    console.log('=== 1. DESKTOP VIEWPORT (1280x900) ===');
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0', timeout: 20000 });

    await page.waitForSelector('[aria-roledescription="carousel"]', { timeout: 10000 });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 400));

    const desktopData = await page.evaluate(() => {
      const section = document.querySelector('[aria-roledescription="carousel"]');
      const card = section.querySelector('div.overflow-hidden');
      const parentContainer = section.parentElement;
      const bCard = card.getBoundingClientRect();
      const bParent = parentContainer.getBoundingClientRect();

      // Check arrows
      const arrowBtns = Array.from(section.querySelectorAll('button[aria-label*="Previous"], button[aria-label*="Next"]'));

      // Check dots and pause/play button
      const dots = Array.from(section.querySelectorAll('button[aria-label*="Go to"]'));
      const pauseBtn = section.querySelector('button[aria-label*="auto-scroll"]');

      return {
        cardWidth: Math.round(bCard.width),
        cardHeight: Math.round(bCard.height),
        parentWidth: Math.round(bParent.width),
        ratio: Math.round((bCard.width / bParent.width) * 100) + '%',
        arrowCount: arrowBtns.length,
        dotsCount: dots.length,
        hasPausePlay: !!pauseBtn
      };
    });
    console.log('Desktop Layout Data:', desktopData);

    // 2. TABLET VIEWPORT (820 x 1180)
    console.log('\n=== 2. TABLET VIEWPORT (820x1180) ===');
    await page.setViewport({ width: 820, height: 1180 });
    await new Promise(r => setTimeout(r, 400));

    const tabletData = await page.evaluate(() => {
      const section = document.querySelector('[aria-roledescription="carousel"]');
      const card = section.querySelector('div.overflow-hidden');
      const parentContainer = section.parentElement;
      const bCard = card.getBoundingClientRect();
      const bParent = parentContainer.getBoundingClientRect();
      const arrowBtns = Array.from(section.querySelectorAll('button[aria-label*="Previous"], button[aria-label*="Next"]'));

      return {
        cardWidth: Math.round(bCard.width),
        cardHeight: Math.round(bCard.height),
        parentWidth: Math.round(bParent.width),
        ratio: Math.round((bCard.width / bParent.width) * 100) + '%',
        arrowCount: arrowBtns.length
      };
    });
    console.log('Tablet Layout Data:', tabletData);

    // 3. MOBILE VIEWPORT (412 x 915)
    console.log('\n=== 3. MOBILE VIEWPORT (412x915) ===');
    await page.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 400));

    const mobileData = await page.evaluate(() => {
      const section = document.querySelector('[aria-roledescription="carousel"]');
      const card = section.querySelector('div.overflow-hidden');
      const bCard = card.getBoundingClientRect();
      const bodyWidth = document.body.clientWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      const arrowBtns = Array.from(section.querySelectorAll('button[aria-label*="Previous"], button[aria-label*="Next"]'));
      const dots = Array.from(section.querySelectorAll('button[aria-label*="Go to"]'));

      return {
        cardWidth: Math.round(bCard.width),
        cardHeight: Math.round(bCard.height),
        hasHorizontalOverflow: scrollWidth > bodyWidth + 2,
        arrowCount: arrowBtns.length,
        dotsCount: dots.length
      };
    });
    console.log('Mobile Layout Data:', mobileData);

    // 4. TEST TOUCH SWIPE ON MOBILE (412x915)
    console.log('\n=== 4. TEST TOUCH SWIPE ON MOBILE ===');
    const beforeSwipeName = await page.$eval('[aria-roledescription="carousel"] span.text-slate-900', el => el.innerText);
    console.log('Mobile before swipe:', beforeSwipeName);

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

    const afterSwipeName = await page.$eval('[aria-roledescription="carousel"] span.text-slate-900', el => el.innerText);
    console.log('Mobile after swipe left:', afterSwipeName);

    // 5. TEST AUTO-ADVANCE (5 seconds)
    console.log('\n=== 5. TEST AUTO-SCROLL (5s) ===');
    console.log('Waiting 5.5s for automatic transition...');
    await new Promise(r => setTimeout(r, 5500));

    const afterAutoScroll = await page.$eval('[aria-roledescription="carousel"] span.text-slate-900', el => el.innerText);
    console.log('After auto-advance:', afterAutoScroll);

    console.log('\nTotal page errors:', pageErrors.length);
  } catch (err) {
    console.error('Test error:', err);
  } finally {
    await browser.close();
  }
})();
