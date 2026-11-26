import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true
  });
  const page = await browser.newPage();
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });

  await page.waitForSelector('[aria-roledescription="carousel"]');
  await page.evaluate(() => {
    const el = document.querySelector('[aria-roledescription="carousel"]');
    if (el) el.scrollIntoView({ block: 'center' });
  });

  const before = await page.$eval('[aria-roledescription="carousel"]', el => el.getAttribute('data-is-hovered'));
  console.log('Before hover:', before);

  const html = await page.evaluate(() => {
    const el = document.querySelector('[aria-roledescription="carousel"]');
    return el ? el.outerHTML.slice(0, 300) : null;
  });
  console.log('HTML snippet:', html);

  // Trigger mouseenter via dispatchEvent or hover
  await page.hover('[aria-roledescription="carousel"]');
  await new Promise(r => setTimeout(r, 200));

  const afterHover = await page.$eval('[aria-roledescription="carousel"]', el => el.getAttribute('data-is-hovered'));
  console.log('After hover:', afterHover);

  // Test Touch Swipe
  const beforeSwipe = await page.$eval('[aria-roledescription="carousel"] [role="group"][aria-roledescription="slide"] span.text-slate-800', el => el.innerText);
  console.log('Before swipe:', beforeSwipe);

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

  await new Promise(r => setTimeout(r, 600));

  const afterSwipe = await page.$eval('[aria-roledescription="carousel"] [role="group"][aria-roledescription="slide"] span.text-slate-800', el => el.innerText);
  console.log('After swipe:', afterSwipe);

  await browser.close();
})();
