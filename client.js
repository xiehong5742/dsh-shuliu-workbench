window.__ModuleLoader__.load({
  id: 'dsh-shuliu-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const panel = 'shuliu-workbench';

    function Icon({ size = 18 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5' }));
    }

    function WorkbenchPanel() {
      const [state, setState] = React.useState({});
      React.useEffect(() => {
        const controller = new AbortController();
        fetch('/api/shuliu-workbench/entry', { signal: controller.signal })
          .then(async response => {
            if (!response.ok) throw new Error('工作台暂时无法连接');
            return response.json();
          })
          .then(setState, error => { if (!controller.signal.aborted) setState({ error: error.message }); });
        return () => controller.abort();
      }, []);

      const surface = { display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', width: '100%', background: '#161c26', color: '#e3e9f3' };
      const bar = { display: 'flex', alignItems: 'center', gap: 9, minHeight: 38, padding: '0 14px', borderBottom: '1px solid #344055', fontSize: 13 };
      return h('section', { style: surface, 'aria-label': '数流工坊面板' },
        h('div', { style: bar }, h(Icon, { size: 16 }), h('strong', null, '数流工坊'),
          state.url && h('a', { href: state.url, target: '_blank', rel: 'noopener noreferrer', style: { marginLeft: 'auto', color: '#f0bc72' } }, '在浏览器打开 ↗')),
        state.error ? h('p', { role: 'alert', style: { padding: '10px 14px' } }, state.error)
          : state.frame ? h('iframe', { src: state.frame, title: '数流工坊工作流画布', style: { flex: 1, border: 0, width: '100%', minHeight: 300 } })
            : h('p', { role: 'status', style: { padding: '10px 14px' } }, '正在打开工作台…'));
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: panel, order: 500, label: '数流工坊' }, Icon));
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: panel }, WorkbenchPanel));
      },
    };
  },
});
