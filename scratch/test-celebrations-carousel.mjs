import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  const pageErrors = [];
  page.on('pageerror', err => {
    pageErrors.push(err.toString());
    console.error('PAGE ERROR:', err.toString());
  });
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
  });

  try {
    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0', timeout: 20000 });
    console.log('Page loaded successfully. Checking Celebrations Carousel...');

    // Wait for celebrations carousel to be visible and scroll it into view
    await page.waitForSelector('[aria-roledescription="carousel"]', { timeout: 10000 });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 500));

    const getCelebrationInfo = async () => {
      return await page.evaluate(() => {
        const carousel = document.querySelector('[aria-roledescription="carousel"]');
        if (!carousel) return null;
        const slide = carousel.querySelector('[role="group"][aria-roledescription="slide"]');
        if (!slide) return null;
        const nameEl = slide.querySelector('span.text-slate-800');
        const headingEl = slide.querySelector('h4');
        const badgeEl = slide.querySelector('div.tracking-widest span:last-child');
        const dots = Array.from(carousel.querySelectorAll('div.flex.items-center.gap-2 button[aria-label*="Go to"]'));
        return {
          name: nameEl ? nameEl.innerText : '',
          heading: headingEl ? headingEl.innerText : '',
          badge: badgeEl ? badgeEl.innerText : '',
          activeDotIndex: dots.findIndex(d => d.getAttribute('aria-current') === 'true'),
          totalDots: dots.length
        };
      });
    };

    const initial = await getCelebrationInfo();
    console.log('Initial slide:', initial);

    // 1. Test clicking Next arrow
    console.log('\n--- Testing Next Button Navigation ---');
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      const nextBtn = carousel.querySelector('button[aria-label*="Next"]');
      if (nextBtn) nextBtn.click();
    });
    await new Promise(r => setTimeout(r, 600)); // wait for slide animation

    const afterNext = await getCelebrationInfo();
    console.log('After Next click:', afterNext);

    // 2. Test clicking Prev arrow
    console.log('\n--- Testing Prev Button Navigation ---');
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      const prevBtn = carousel.querySelector('button[aria-label*="Previous"]');
      if (prevBtn) prevBtn.click();
    });
    await new Promise(r => setTimeout(r, 600));

    const afterPrev = await getCelebrationInfo();
    console.log('After Prev click (back to initial):', afterPrev);

    // 3. Test Auto-scroll (wait 5.5s)
    console.log('\n--- Testing 5s Auto-advance ---');
    console.log('Waiting 5.5 seconds for auto-scroll...');
    await new Promise(r => setTimeout(r, 5500));
    const afterAutoScroll = await getCelebrationInfo();
    console.log('After Auto-scroll:', afterAutoScroll);

    // 4. Test Hover Pause (hover for 5.5s, slide should NOT change)
    console.log('\n--- Testing Hover Pause ---');
    const beforeHover = await getCelebrationInfo();
    console.log('Before hover:', beforeHover.name);

    // Move mouse over the card
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      carousel.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true }));
    });
    await new Promise(r => setTimeout(r, 200));

    const isHovered = await page.$eval('[aria-roledescription="carousel"]', el => el.getAttribute('data-is-hovered'));
    console.log('Carousel isHovered state:', isHovered);

    console.log('Holding hover for 5.5s...');
    await new Promise(r => setTimeout(r, 5500));

    const afterHover = await getCelebrationInfo();
    console.log('After hover 5.5s:', afterHover.name);
    const hoverPaused = beforeHover.name === afterHover.name;
    console.log('Auto-scroll paused on hover:', hoverPaused);

    // Unhover
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      carousel.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, cancelable: true }));
    });
    await new Promise(r => setTimeout(r, 200));

    // 5. Test Mobile viewport & Touch Swipe
    console.log('\n--- Testing Mobile Viewport & Swipe Gesture ---');
    await page.setViewport({ width: 375, height: 667, isMobile: true, hasTouch: true });
    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      if (carousel) carousel.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 500));

    const mobileBeforeSwipe = await getCelebrationInfo();
    console.log('Mobile before swipe:', mobileBeforeSwipe.name);

    await page.evaluate(() => {
      const carousel = document.querySelector('[aria-roledescription="carousel"]');
      const tStart = new Touch({ identifier: Date.now(), target: carousel, clientX: 280, clientY: 200 });
      const tMove = new Touch({ identifier: Date.now(), target: carousel, clientX: 80, clientY: 200 });
      const tEnd = new Touch({ identifier: Date.now(), target: carousel, clientX: 80, clientY: 200 });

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

    await new Promise(r => setTimeout(r, 800));
    const mobileAfterSwipe = await getCelebrationInfo();
    console.log('Mobile after swipe left:', mobileAfterSwipe.name);

    // 6. Test Language Toggle (Tamil)
    console.log('\n--- Testing Language Toggle to Tamil ---');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const taBtn = buttons.find(b => b.innerText.includes('தமிழ்'));
      if (taBtn) taBtn.click();
    });
    await new Promise(r => setTimeout(r, 1000));

    const tamilCelebration = await getCelebrationInfo();
    console.log('Tamil Celebration Info:', tamilCelebration);

    console.log('\nTotal page errors encountered:', pageErrors.length);
  } catch (err) {
    console.error('Test script error:', err);
  } finally {
    await browser.close();
  }
})();
