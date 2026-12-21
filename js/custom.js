/*!
 * 站点自定义脚本
 * ---------------------------------------------
 * 1. 修正 Fluid 把「代码语言标签 / 复制按钮」注入 <pre class="mermaid"> 的问题。
 *    这些 div 会污染 mermaid 读取的图表源码，导致 Syntax error。
 * 2. 主动触发 mermaid 渲染（主题的刷新回调在首屏不会执行）。
 */
(function () {
  // ---- 1. 阻止 code-widget 污染 mermaid 源码 ----
  if (window.Fluid && Fluid.plugins && !Fluid.plugins.__kkPatched) {
    var original = Fluid.plugins.codeWidget;

    Fluid.plugins.codeWidget = function () {
      try {
        original.apply(this, arguments);
      } finally {
        cleanWidgets();
      }
    };

    Fluid.plugins.__kkPatched = true;
  }

  function cleanWidgets() {
    var widgets = document.querySelectorAll('pre.mermaid .code-widget');
    for (var i = 0; i < widgets.length; i++) {
      widgets[i].parentNode.removeChild(widgets[i]);
    }
  }

  // ---- 2. 渲染流程图 ----
  var tries = 0;

  function renderMermaid() {
    var nodes = document.querySelectorAll('pre.mermaid');

    if (!nodes.length) {
      return;
    }

    if (!window.mermaid) {
      if (tries++ < 100) {
        setTimeout(renderMermaid, 100);
      }
      return;
    }

    cleanWidgets();

    try {
      window.mermaid.init(undefined, nodes);
    } catch (e) {
      if (window.console) {
        console.warn('[custom] mermaid render failed:', e);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderMermaid);
  } else {
    renderMermaid();
  }
})();

/*!
 * 阅读体验强化（A 套餐）
 * ---------------------------------------------
 * 1. 代码块：语言标签 + 复制按钮，超过 24 行自动折叠
 * 2. 表格：外包滚动容器，溢出时右缘渐隐提示
 * 3. 移动端：在文章开头插入可折叠目录（Fluid 的侧栏目录在小屏会被隐藏）
 */
(function () {
  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function copyText(text, btn) {
    var flash = function (ok) {
      btn.textContent = ok ? '已复制' : '复制失败';
      setTimeout(function () {
        btn.textContent = '复制';
      }, 1600);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        flash(true);
      }, function () {
        flash(false);
      });
      return;
    }

    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      flash(ok);
    } catch (e) {
      flash(false);
    }
  }

  function enhanceCode(root) {
    var figures = root.querySelectorAll('figure.highlight');

    Array.prototype.forEach.call(figures, function (fig) {
      if (fig.dataset.kkCode) {
        return;
      }
      fig.dataset.kkCode = '1';

      var classes = (fig.className || '').split(/\s+/);
      var langIndex = classes.indexOf('highlight');
      var lang = langIndex > -1 && classes[langIndex + 1] ? classes[langIndex + 1] : 'code';

      var table = fig.querySelector('table');
      if (!table) {
        return;
      }

      var code = fig.querySelector('td.code pre') || fig.querySelector('pre');
      var lineCount = fig.querySelectorAll('td.gutter .line').length;

      var bar = document.createElement('div');
      bar.className = 'kk-code-bar';

      var langEl = document.createElement('span');
      langEl.className = 'kk-code-lang';
      langEl.textContent = lang;

      var actions = document.createElement('div');
      actions.className = 'kk-code-actions';

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'kk-code-btn';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', function () {
        if (!code) {
          return;
        }
        copyText((code.innerText || code.textContent || '').replace(/\n+$/, ''), copyBtn);
      });
      actions.appendChild(copyBtn);

      var foldBtn = null;
      if (lineCount > 24) {
        foldBtn = document.createElement('button');
        foldBtn.type = 'button';
        foldBtn.className = 'kk-code-btn';
        foldBtn.textContent = '展开 · ' + lineCount + ' 行';
        foldBtn.addEventListener('click', function () {
          var folded = fig.classList.toggle('kk-folded');
          foldBtn.textContent = folded ? '展开 · ' + lineCount + ' 行' : '收起';
        });
        actions.appendChild(foldBtn);
      }

      bar.appendChild(langEl);
      bar.appendChild(actions);

      var scroller = document.createElement('div');
      scroller.className = 'kk-code-scroll';
      table.parentNode.insertBefore(scroller, table);
      scroller.appendChild(table);

      fig.insertBefore(bar, fig.firstChild);

      if (foldBtn) {
        fig.classList.add('kk-folded');
      }
    });
  }

  function markTableOverflow(wrap) {
    var table = wrap.querySelector('table');
    if (!table) {
      return;
    }
    if (table.scrollWidth > wrap.clientWidth + 2) {
      wrap.classList.add('kb-scrollable');
    } else {
      wrap.classList.remove('kb-scrollable');
    }
  }

  function enhanceTables(root) {
    var tables = root.querySelectorAll('table');

    Array.prototype.forEach.call(tables, function (table) {
      if (table.closest('.kk-table-wrap') || table.closest('figure.highlight')) {
        return;
      }

      var wrap = document.createElement('div');
      wrap.className = 'kk-table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);

      var cols = table.querySelectorAll('tr:first-child > th, tr:first-child > td').length;
      if (cols >= 4) {
        table.classList.add('kb-wide');
      }

      requestAnimationFrame(function () {
        markTableOverflow(wrap);
      });
    });
  }

  function enhanceToc(root) {
    var container = root.parentNode;
    if (!container || container.querySelector('.kk-toc-mobile')) {
      return;
    }

    var headings = root.querySelectorAll('h2[id], h3[id]');
    if (headings.length < 3) {
      return;
    }

    var details = document.createElement('details');
    details.className = 'kk-toc-mobile';

    var summary = document.createElement('summary');
    var label = document.createElement('span');
    label.textContent = '目录';
    var count = document.createElement('span');
    count.className = 'kk-toc-mobile-count';
    count.textContent = headings.length + ' 节';
    summary.appendChild(label);
    summary.appendChild(count);

    var list = document.createElement('ol');
    Array.prototype.forEach.call(headings, function (h) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent.replace(/^#+\s*/, '').trim();
      if (h.tagName === 'H3') {
        li.style.marginLeft = '0.6rem';
      }
      a.addEventListener('click', function () {
        details.open = false;
      });
      li.appendChild(a);
      list.appendChild(li);
    });

    details.appendChild(summary);
    details.appendChild(list);
    container.insertBefore(details, root);
  }

  ready(function () {
    var body = document.querySelector('.post-content .markdown-body');
    if (!body) {
      return;
    }

    enhanceCode(body);
    enhanceTables(body);
    enhanceToc(body);

    var wraps = [];
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        wraps = Array.prototype.slice.call(document.querySelectorAll('.kk-table-wrap'));
        wraps.forEach(markTableOverflow);
      }, 200);
    });
  });
})();