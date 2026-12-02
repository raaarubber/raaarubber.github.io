#!/usr/bin/env node
'use strict';
// Checks data-edit markers in HTML pages against the rules in SKILL.md.
//   node .claude/skills/easy-edit/check-markers.js page.html [more.html …]
// Exit code 1 if any errors. No dependencies: a small tag tokenizer is enough for hand-written pages.

const fs = require('fs');

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const KINDS = /^(text|multiline|image|tel|email|url|attr:[\w-]+)$/;
const TEXT_ONLY = new Set(['text', 'tel', 'email', 'url']);

function parseAttrs(s) {
  const out = {};
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(s))) out[m[1].toLowerCase()] = (m[2] ?? m[3] ?? m[4] ?? '').replace(/&(amp|quot|lt|gt|#39);/g, (_, e) => ({ amp: '&', quot: '"', lt: '<', gt: '>', '#39': "'" })[e]);
  return out;
}

// Builds a light element tree: { tag, attrs, line, children, parent, text }.
function tree(html) {
  const root = { tag: '#root', attrs: {}, children: [], parent: null, text: '' };
  let cur = root;
  const lineAt = (i) => html.slice(0, i).split('\n').length;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let m, last = 0;
  while ((m = re.exec(html))) {
    cur.text += html.slice(last, m.index);
    last = re.lastIndex;
    if (m[1]) { // closing tag: pop to the matching element (tolerates omitted end tags)
      const t = m[1].toLowerCase();
      let e = cur;
      while (e !== root && e.tag !== t) e = e.parent;
      if (e !== root) cur = e.parent;
    } else if (m[2]) {
      const el = { tag: m[2].toLowerCase(), attrs: parseAttrs(m[3]), line: lineAt(m.index), children: [], parent: cur, text: '' };
      cur.children.push(el);
      if (RAW.has(el.tag)) {
        const end = html.toLowerCase().indexOf(`</${el.tag}`, last);
        el.text = html.slice(last, end < 0 ? html.length : end);
        re.lastIndex = last = end < 0 ? html.length : end;
      } else if (!VOID.has(el.tag) && !/\/\s*$/.test(m[3])) cur = el;
    }
  }
  return root;
}

function* walk(el) { for (const c of el.children) { yield c; yield* walk(c); } }
const up = (el, pred) => { for (let e = el.parent; e; e = e.parent) if (pred(e)) return e; return null; };

function check(file) {
  const html = fs.readFileSync(file, 'utf8');
  const root = tree(html);
  const errors = [], warnings = [];
  const at = (el, msg, list = errors) => list.push(`${file}:${el.line} <${el.tag}> ${msg}`);
  let fields = 0, sections = new Set();

  for (const el of walk(root)) {
    const a = el.attrs;
    if ('data-edit-section' in a) sections.add(a['data-edit-section']);
    if ('data-edit-route' in a && !('data-edit-section' in a)) at(el, 'data-edit-route without data-edit-section (ignored)', warnings);

    if ('data-edit-list' in a) {
      if (!a['data-edit-list']) at(el, 'data-edit-list needs a name, e.g. data-edit-list="Products"');
      if (up(el, (e) => 'data-edit-list' in e.attrs)) at(el, 'lists cannot be nested');
      if (!el.children.length) at(el, 'list has no items; the last item is the template for new ones');
      if (!('data-item-label' in a)) at(el, 'add data-item-label="…" (name of one item)', warnings);
      const withFields = el.children.filter((c) => 'data-edit' in c.attrs || [...walk(c)].some((d) => 'data-edit' in d.attrs));
      if (el.children.length && !withFields.length) at(el, 'list items contain no data-edit fields');
    }

    if (!('data-edit' in a)) continue;
    fields++;
    const k = a['data-edit'] || 'text';
    if (!KINDS.test(k)) { at(el, `unknown data-edit="${k}"`); continue; }
    if (!a['data-label']) at(el, `data-edit="${k}" has no data-label (owner sees "${el.tag}")`, warnings);

    if (TEXT_ONLY.has(k) && el.children.length) {
      at(el, `data-edit="${k}" contains <${el.children.map((c) => c.tag).join('>, <')}>; saving would delete them. Mark a text-only <span> instead.`);
    }
    if (k === 'multiline' && el.children.some((c) => c.tag !== 'br')) {
      at(el, 'data-edit="multiline" may contain only text and <br>');
    }
    if (k === 'image' && el.tag !== 'img') at(el, 'data-edit="image" must be on an <img>');
    if (['tel', 'email', 'url'].includes(k) && el.tag !== 'a' && !up(el, (e) => e.tag === 'a')) {
      at(el, `data-edit="${k}" must be on an <a> or inside one`);
    }
    if (k.startsWith('attr:') && !(k.slice(5).toLowerCase() in a)) at(el, `attribute "${k.slice(5)}" is missing; the field would start empty`, warnings);
  }

  const title = [...walk(root)].find((e) => e.tag === 'title');
  if (title && !('data-edit' in title.attrs)) at(title, 'page title is not editable: add data-edit="text" data-label="Browser tab title"', warnings);
  const desc = [...walk(root)].find((e) => e.tag === 'meta' && e.attrs.name === 'description');
  if (desc && desc.attrs['data-edit'] !== 'attr:content') at(desc, 'description is not editable: add data-edit="attr:content"', warnings);
  if (!fields) errors.push(`${file}: no data-edit fields; Easy edit will be empty`);

  for (const w of warnings) console.log('warning ' + w);
  for (const e of errors) console.log('ERROR   ' + e);
  console.log(`${file}: ${fields} fields, ${sections.size} sections (${[...sections].join(', ') || 'only General'}), ${errors.length} errors, ${warnings.length} warnings`);
  return errors.length;
}

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node check-markers.js page.html [...]'); process.exit(2); }
process.exit(files.reduce((n, f) => n + check(f), 0) ? 1 : 0);
