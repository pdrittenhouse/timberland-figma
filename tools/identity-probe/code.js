"use strict";
const ns = 'timberlandAudit';
const marker = 'DS01-synthetic-v1';
function mark(n, value) {
    n.setSharedPluginData(ns, 'identity', value);
    n.setPluginData('identity', value);
}
async function run() {
    const p = figma.currentPage;
    if (figma.command !== 'inspect') {
        const name = figma.command === 'library' ? 'DS01 Library' : 'DS01 Consumer';
        if (figma.root.name !== name || figma.root.children.length !== 1 || p.children.length ||
            (await figma.variables.getLocalVariableCollectionsAsync()).length)
            throw Error('Requires an empty single-page fixture named ' + name);
        if (figma.command === 'library') {
            await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
            const c = figma.variables.createVariableCollection('Probe');
            const base = figma.variables.createVariable('Blue', c, 'COLOR');
            const action = figma.variables.createVariable('Action', c, 'COLOR');
            base.setValueForMode(c.defaultModeId, { r: .07, g: .23, b: .49 });
            action.setValueForMode(c.defaultModeId, figma.variables.createVariableAlias(base));
            const icons = ['Square', 'Circle'].map((label, i) => {
                const icon = figma.createComponent();
                icon.name = 'Probe/' + label;
                icon.resize(16, 16);
                icon.x = i * 48;
                icon.cornerRadius = i * 8;
                icon.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
                mark(icon, label);
                return icon;
            });
            const b = figma.createComponent();
            b.name = 'Probe/Button';
            b.y = 64;
            b.layoutMode = 'HORIZONTAL';
            b.itemSpacing = 12;
            b.paddingTop = b.paddingBottom = 14;
            b.paddingLeft = b.paddingRight = 20;
            b.cornerRadius = 8;
            b.counterAxisAlignItems = 'CENTER';
            b.primaryAxisSizingMode = 'AUTO';
            b.counterAxisSizingMode = 'AUTO';
            b.fills = [figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }, 'color', action)];
            const icon = icons[0].createInstance();
            b.appendChild(icon);
            icon.componentPropertyReferences = { mainComponent: b.addComponentProperty('Symbol', 'INSTANCE_SWAP', icons[0].id) };
            const label = figma.createText();
            label.characters = 'Explore';
            label.fontSize = 16;
            label.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
            b.appendChild(label);
            label.componentPropertyReferences = { characters: b.addComponentProperty('Label', 'TEXT', 'Explore') };
            mark(b, 'button');
            mark(p, marker);
            figma.viewport.scrollAndZoomIntoView([b, ...icons]);
        }
        else if (figma.command === 'consumer') {
            const keys = await figma.clientStorage.getAsync(marker);
            if (!keys)
                throw Error('Run Read probe identities in the published library first');
            const [b, other] = await Promise.all([keys.button, keys.Circle].map(k => figma.importComponentByKeyAsync(k)));
            if (p.children.length)
                throw Error('Consumer changed, aborting');
            const frame = figma.createFrame();
            frame.name = 'Probe';
            frame.resize(500, 230);
            frame.fills = [{ type: 'SOLID', color: { r: .92, g: .94, b: .98 } }];
            mark(frame, 'frame');
            const a = b.createInstance();
            frame.appendChild(a);
            a.x = 24;
            a.y = 32;
            mark(a, 'first');
            const second = b.createInstance();
            frame.appendChild(second);
            second.x = 240;
            second.y = 32;
            second.name = 'Renamed';
            mark(second, 'second');
            const props = Object.entries(second.componentProperties);
            const label = props.find(([, v]) => v.type === 'TEXT');
            const symbol = props.find(([, v]) => v.type === 'INSTANCE_SWAP');
            if (!label || !symbol)
                throw Error('Published properties unavailable');
            second.setProperties({ [label[0]]: 'Discover', [symbol[0]]: other.id });
            const duplicate = a.clone();
            duplicate.y = 125;
            duplicate.name = 'Copy collision';
            const detached = second.clone();
            detached.y = 125;
            detached.detachInstance().name = 'Detached';
            // Moved instance: the same instance reparented into a second frame and repositioned; its identity marker must survive.
            const lane = figma.createFrame();
            lane.name = 'Probe lane';
            lane.resize(200, 120);
            lane.x = 520;
            lane.fills = [];
            const moved = b.createInstance();
            frame.appendChild(moved);
            moved.x = 24;
            moved.y = 180;
            mark(moved, 'moved');
            lane.appendChild(moved);
            moved.x = 12;
            moved.y = 12;
            mark(lane, 'lane');
            mark(p, marker);
            figma.viewport.scrollAndZoomIntoView([frame]);
        }
        else
            throw Error('Unknown command');
    }
    if (p.getSharedPluginData(ns, 'identity') !== marker)
        throw Error('Not a probe page');
    const keys = {};
    const rows = [];
    for (const n of p.findAll(x => x.type === 'COMPONENT' || x.type === 'INSTANCE' || x.type === 'FRAME')) {
        const id = n.getSharedPluginData(ns, 'identity');
        if (n.type === 'COMPONENT' && id)
            keys[id] = n.key;
        const main = n.type === 'INSTANCE' ? await n.getMainComponentAsync() : null;
        rows.push({ node: n.id, type: n.type, name: n.name, shared: id, private: n.getPluginData('identity'),
            key: (main === null || main === void 0 ? void 0 : main.key) || (n.type === 'COMPONENT' ? n.key : null), properties: n.type === 'INSTANCE' ? n.componentProperties : null,
            bindings: n.boundVariables });
    }
    if (keys.button && keys.Circle)
        await figma.clientStorage.setAsync(marker, keys);
    figma.showUI('<textarea readonly style="width:98%;height:96%"></textarea><script>onmessage=e=>document.querySelector("textarea").value=JSON.stringify(e.data.pluginMessage,null,2)</script>', { width: 480, height: 400 });
    figma.ui.postMessage(rows);
}
run().catch(e => figma.closePlugin(String(e)));
