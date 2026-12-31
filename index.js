const express = require('express');
const puppeteer = require('puppeteer');
const Jimp = require('jimp');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

let latestPixels = [];
let browserPage = null;
let statusMessage = 'Booting Windows 95...';

// Launch headless Chrome and auto-boot v86 Windows 95
(async () => {
  try {
    const browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    browserPage = await browser.newPage();
    await browserPage.setViewport({ width: 640, height: 480 });
    await browserPage.goto('https://copy.sh', {
      waitUntil: 'networkidle2',
      timeout: 60000
    });

    statusMessage = 'Windows 95 Running';

    // Capture and downscale to 16x16 every 500ms
    setInterval(async () => {
      if (!browserPage) return;
      try {
        const screenshot = await browserPage.screenshot({ type: 'png' });
        const image = await Jimp.read(screenshot);
        image.resize(16, 16);

        const pixels = [];
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const hex = image.getPixelColor(x, y);
            const { r, g, b } = Jimp.intToRGBA(hex);
            pixels.push({ x, y, r, g, b });
          }
        }
        latestPixels = pixels;
      } catch (err) {
        console.error('Frame error:', err.message);
      }
    }, 500);
  } catch (err) {
    statusMessage = 'Launch Error: ' + err.message;
    console.error(err);
  }
})();

// 1. Endpoint for Keyboard Input (GET or POST)
app.all('/key', async (req, res) => {
  const key = req.body.key || req.query.key;
  if (!browserPage) return res.status(503).send('Emulator still starting');
  if (!key) return res.status(400).send('Missing key parameter');

  try {
    await browserPage.keyboard.press(key);
    res.send(`Sent key: ${key}`);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// 2. Web Keyboard Controller (Open this in your own browser to type)
app.get('/controller', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;background:#111;color:#fff;padding:20px;">
        <h2>v86 Windows 95 Keyboard Bridge</h2>
        <p>Click inside the box below and type on your keyboard to send keys to Roblox:</p>
        <input id="box" autofocus placeholder="Type here..." style="font-size:18px;padding:10px;width:300px;" />
        <p id="log">Ready</p>
        <script>
          const box = document.getElementById('box');
          const log = document.getElementById('log');
          box.addEventListener('keydown', async (e) => {
            e.preventDefault();
            log.innerText = 'Sending: ' + e.key;
            await fetch('/key?key=' + encodeURIComponent(e.key));
          });
        </script>
      </body>
    </html>
  `);
});

// 3. Catch-all route: ANY other path or GET/POST returns the frame (prevents HTTP 404s)
app.all('*', (req, res) => {
  res.json({
    status: statusMessage,
    width: 16,
    height: 16,
    pixels: latestPixels
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
