#!/usr/bin/env node
/**
 * Chatbot Layout Verification Script
 * Verifies the chatbot layout using Edge headless --dump-dom.
 * Note: Edge headless has a fixed viewport (~518px) in this environment.
 * Run with: node scripts/chatbot-layout-check.js
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Configuration
const CHATBOT_DIR = path.join(__dirname, '..', 'chatbot');
const TEMP_DIR = path.join(os.tmpdir(), 'opencode', 'chatbot-check');
const SHOTS_DIR = path.join(os.tmpdir(), 'opencode', 'chatbot-shots');
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

// Bootstrap HTML to inject
const BOOTSTRAP_HTML = `
<script>
(function() {
  // Seed localStorage with 8 messages
  const history = [];
  for (let i = 0; i < 8; i++) {
    history.push({ role: i % 2 === 0 ? 'user' : 'assistant', content: 'Mensaje de prueba ' + (i + 1) });
  }
  localStorage.setItem('rj_chat_history', JSON.stringify(history));

  // Auto-open chat on load
  window.addEventListener('load', () => {
    const btn = document.getElementById('openChatBtn');
    if (btn) btn.click();

    // Wait a bit for dialog to open and measure
    setTimeout(() => {
      const measure = document.createElement('pre');
      measure.id = 'MEASURE';
      measure.style.display = 'none';
      const input = document.getElementById('chatInput');
      const form = document.getElementById('chatForm');
      const dialog = document.getElementById('chatDialog');
      const dialogInner = document.querySelector('.chat-dialog-inner');
      const typingIndicator = document.getElementById('typingIndicator');
      const fabBadge = document.querySelector('.fab-badge');
      const body = document.body;

      const getRect = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          display: cs.display,
        };
      };

      measure.textContent = JSON.stringify({
        input: getRect(input),
        form: getRect(form),
        dialog: getRect(dialogInner),
        body: getRect(body),
        typingIndicator: getRect(typingIndicator),
        fabBadge: getRect(fabBadge),
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
      });
      document.body.appendChild(measure);
    }, 500);
  });
})();
</script>
`;

// Copy chatbot files to temp dir and inject bootstrap
function prepareTestFiles(modifyBreakpoint = false) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  const files = ['index.html', 'styles.css', 'config.js', 'context.js', 'prompt.js', 'app.js'];
  for (const file of files) {
    const src = path.join(CHATBOT_DIR, file);
    const dest = path.join(TEMP_DIR, file);
    fs.copyFileSync(src, dest);
  }

  // Optionally modify CSS breakpoint for mobile layout testing
  if (modifyBreakpoint) {
    const cssPath = path.join(TEMP_DIR, 'styles.css');
    let css = fs.readFileSync(cssPath, 'utf-8');
    // Change mobile breakpoint from 499px to 600px to trigger mobile layout at 518px viewport
    css = css.replace(/@media \(max-width: 499px\)/g, '@media (max-width: 600px)');
    css = css.replace(/@media \(min-width: 500px\)/g, '@media (min-width: 601px)');
    fs.writeFileSync(cssPath, css);
  }

  // Inject bootstrap into index.html
  const indexPath = path.join(TEMP_DIR, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf-8');
  html = html.replace('</body>', BOOTSTRAP_HTML + '\n</body>');
  fs.writeFileSync(indexPath, html);

  return path.join(TEMP_DIR, 'index.html').replace(/\\/g, '/');
}

// Run Edge headless and get dump-dom output
function runEdgeDumpDom(indexHtmlPath, shotName) {
  const shotPath = path.join(SHOTS_DIR, shotName + '.png').replace(/\\/g, '/');
  const cmd = `"${EDGE_PATH}" --headless=new --disable-gpu --hide-scrollbars --window-size=518,640 --virtual-time-budget=5000 --screenshot="${shotPath}" --dump-dom "file:///${indexHtmlPath}"`;
  const output = execSync(cmd, { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024, timeout: 30000 });
  return output;
}

// Parse MEASURE from dump-dom output
function parseMeasure(output) {
  // Match <pre id="MEASURE" ...>content</pre> with possible attributes
  const match = output.match(/<pre id="MEASURE"[^>]*>([\s\S]*?)<\/pre>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1].trim());
  } catch {
    return null;
  }
}

// Asserts to verify
const ASSERTS_DESKTOP = [
  {
    name: 'Input visible',
    check: (rects) => rects.input && rects.input.bottom <= rects.innerHeight && rects.input.top >= 0,
  },
  {
    name: 'Form visible',
    check: (rects) => rects.form && rects.form.bottom <= rects.innerHeight + 1,
  },
  {
    name: 'No dialog scroll (scrollHeight === clientHeight)',
    check: (rects) => rects.dialog && rects.dialog.scrollHeight === rects.dialog.clientHeight,
  },
  {
    name: 'No horizontal overflow',
    check: (rects) => rects.body && rects.body.scrollWidth <= rects.innerWidth + 1,
  },
  {
    name: 'Typing indicator hidden',
    check: (rects) => rects.typingIndicator && rects.typingIndicator.display === 'none',
  },
  {
    name: 'FAB badge hidden',
    check: (rects) => rects.fabBadge && rects.fabBadge.display === 'none',
  },
  {
    name: 'Desktop centered (420px, top>0, bottom<innerHeight)',
    check: (rects) => rects.dialog &&
      Math.abs(rects.dialog.width - 420) <= 2 &&
      rects.dialog.top > 0 &&
      rects.dialog.bottom < rects.innerHeight,
  },
];

const ASSERTS_MOBILE = [
  {
    name: 'Input visible',
    check: (rects) => rects.input && rects.input.bottom <= rects.innerHeight && rects.input.top >= 0,
  },
  {
    name: 'Form visible',
    check: (rects) => rects.form && rects.form.bottom <= rects.innerHeight + 1,
  },
  {
    name: 'No dialog scroll (scrollHeight === clientHeight)',
    check: (rects) => rects.dialog && rects.dialog.scrollHeight === rects.dialog.clientHeight,
  },
  {
    name: 'No horizontal overflow',
    check: (rects) => rects.body && rects.body.scrollWidth <= rects.innerWidth + 1,
  },
  {
    name: 'Typing indicator hidden',
    check: (rects) => rects.typingIndicator && rects.typingIndicator.display === 'none',
  },
  {
    name: 'FAB badge hidden',
    check: (rects) => rects.fabBadge && rects.fabBadge.display === 'none',
  },
  {
    name: 'Mobile full-width (dialog width ≈ innerWidth)',
    check: (rects) => rects.dialog && Math.abs(rects.dialog.width - rects.innerWidth) <= 2,
  },
];

// Run test with given asserts
function runTest(name, indexHtmlPath, asserts, shotName) {
  console.log(`\n📱 Probando ${name}...`);

  try {
    const output = runEdgeDumpDom(indexHtmlPath, shotName);
    const measure = parseMeasure(output);

    if (!measure) {
      console.log('  ❌ No se pudo extraer MEASURE del output');
      return { passes: 0, fails: asserts.length, errors: ['MEASURE missing'] };
    }

    console.log(`   Viewport: ${measure.innerWidth}x${measure.innerHeight}`);
    console.log(`   Dialog: ${measure.dialog ? measure.dialog.width + 'x' + measure.dialog.height : 'N/A'}`);

    const viewportPasses = [];
    const viewportFails = [];

    for (const assert of asserts) {
      const pass = assert.check(measure);
      if (pass) {
        viewportPasses.push(assert.name);
      } else {
        viewportFails.push(assert.name);
      }
    }

    console.log(`  ✅ ${viewportPasses.length} passed, ❌ ${viewportFails.length} failed`);
    if (viewportFails.length > 0) {
      for (const fail of viewportFails) console.log(`     - ${fail}`);
    }

    return {
      viewport: name,
      passes: viewportPasses.length,
      fails: viewportFails.length,
      passList: viewportPasses,
      failList: viewportFails,
    };
  } catch (err) {
    console.log(`  ❌ Error: ${err.message}`);
    return { viewport: name, passes: 0, fails: asserts.length, errors: [err.message] };
  }
}

// Main
async function main() {
  console.log('🔧 Preparando archivos de prueba...');

  // Test 1: Desktop layout at fixed viewport (~518px)
  console.log('   Preparando para layout desktop (breakpoint original)...');
  const desktopIndexPath = prepareTestFiles(false);
  console.log(`   Archivos en: ${desktopIndexPath}`);

  const desktopResult = runTest('desktop (518px viewport)', desktopIndexPath, ASSERTS_DESKTOP, 'desktop');

  // Test 2: Mobile layout by temporarily raising breakpoint to 600px
  console.log('\n   Preparando para layout mobile (breakpoint elevado a 600px)...');
  const mobileIndexPath = prepareTestFiles(true);
  console.log(`   Archivos en: ${mobileIndexPath}`);

  const mobileResult = runTest('mobile (518px viewport, breakpoint 600px)', mobileIndexPath, ASSERTS_MOBILE, 'mobile');

  // Summary
  console.log('\n\n========================================');
  console.log('📊 RESUMEN DE RESULTADOS');
  console.log('========================================\n');

  const results = [
    { ...desktopResult, name: 'Desktop layout' },
    { ...mobileResult, name: 'Mobile layout (simulated)' },
  ];

  let totalPasses = 0;
  let totalFails = 0;

  for (const r of results) {
    const status = r.fails === 0 ? '✅ PASS' : '❌ FAIL';
    console.log(`${status} ${r.name}: ${r.passes}/${r.passes + r.fails} asserts`);
    totalPasses += r.passes;
    totalFails += r.fails;
  }

  console.log(`\nTotal: ${totalPasses} passed, ${totalFails} failed`);
  console.log(`Capturas en: ${SHOTS_DIR}`);

  if (totalFails > 0) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Error fatal:', err);
  process.exit(1);
});