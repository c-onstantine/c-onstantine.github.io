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