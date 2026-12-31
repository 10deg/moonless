// Keep Markdown's hard breaks, but give each verse its own hanging indent
// when a narrow screen forces the line to wrap. Leave prose paragraphs alone.
export function rehypeVerse() {
  return (tree, file) => {
    // The collection itself identifies verse, even for an untagged poem.
    if (!/(^|[\\/])src[\\/]content[\\/]blog[\\/]/.test(file.path)) return;
    for (const stanza of tree.children) {
      if (stanza.tagName !== 'p' || !stanza.children.some((node) => node.tagName === 'br'))
        continue;
      const lines = [];
      let start = 0;
      for (const [i, node] of stanza.children.entries()) {
        if (node.tagName !== 'br') continue;
        lines.push(verse(stanza.children.slice(start, i)), node);
        start = i + 1;
      }
      lines.push(verse(stanza.children.slice(start)));
      stanza.children = lines;
    }
  };
}

function verse(children) {
  return { type: 'element', tagName: 'span', properties: { className: ['verse'] }, children };
}
