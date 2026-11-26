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
    console.log('=== 1. VERIFYING DESKTOP CARD (1280x900) ===');
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0', timeout: 20000 });

    await page.waitForSelector('[aria-roledescription="carousel"]', { timeout: 10000 });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 400));

    const cardStylesDesktop = await page.evaluate(() => {
      const card = document.querySelector('[aria-roledescription="carousel"] div.overflow-hidden');
      const cs = window.getComputedStyle(card);
      const leftBar = card.querySelector('.bg-\\[\\#54091b\\].absolute');
      const glow = card.querySelector('.blur-xl');
      return {
        backgroundColor: cs.backgroundColor,
        borderTopLeftRadius: cs.borderTopLeftRadius,
        borderTopRightRadius: cs.borderTopRightRadius,
        borderBottomRightRadius: cs.borderBottomRightRadius,
        borderBottomLeftRadius: cs.borderBottomLeftRadius,
        borderWidth: cs.borderWidth,
        borderStyle: cs.borderStyle,
        hasLeftAccentBar: !!leftBar,
        hasGlow: !!glow,
        width: Math.round(card.getBoundingClientRect().width),
        height: Math.round(card.getBoundingClientRect().height)
      };
    });
    console.log('Desktop Card Style & Geometry:', cardStylesDesktop);

    // 2. MOBILE VIEWPORT (412 x 915)
    console.log('\n=== 2. VERIFYING MOBILE CARD (412x915) ===');
    await page.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 400));

    const cardStylesMobile = await page.evaluate(() => {
      const card = document.querySelector('[aria-roledescription="carousel"] div.overflow-hidden');
      const cs = window.getComputedStyle(card);
      const leftBar = card.querySelector('.bg-\\[\\#54091b\\].absolute');
      const glow = card.querySelector('.blur-xl');
      return {
        backgroundColor: cs.backgroundColor,
        borderTopLeftRadius: cs.borderTopLeftRadius,
        borderTopRightRadius: cs.borderTopRightRadius,
        borderBottomRightRadius: cs.borderBottomRightRadius,
        borderBottomLeftRadius: cs.borderBottomLeftRadius,
        borderWidth: cs.borderWidth,
        borderStyle: cs.borderStyle,
        hasLeftAccentBar: !!leftBar,
        hasGlow: !!glow,
        width: Math.round(card.getBoundingClientRect().width),
        height: Math.round(card.getBoundingClientRect().height)
      };
    });
    console.log('Mobile Card Style & Geometry:', cardStylesMobile);

    // 3. CHECK CONTENT INTEGRITY
    console.log('\n=== 3. CONTENT INTEGRITY CHECK ===');
    const content = await page.evaluate(() => {
      const card = document.querySelector('[aria-roledescription="carousel"] div.overflow-hidden');
      return {
        emoji: card.querySelector('span[role="img"]')?.innerText,
        badge: card.querySelector('div.tracking-wider span:last-child')?.innerText,
        heading: card.querySelector('h4')?.innerText,
        name: card.querySelector('span.text-slate-900')?.innerText,
        desc: card.querySelector('p')?.innerText,
        footer: card.querySelector('div.border-t')?.innerText.replace(/\n/g, ' ')
      };
    });
    console.log('Card Content Details:', content);

    console.log('\nTotal page errors:', pageErrors.length);
  } catch (err) {
    console.error('Test error:', err);
  } finally {
    await browser.close();
  }
})();
