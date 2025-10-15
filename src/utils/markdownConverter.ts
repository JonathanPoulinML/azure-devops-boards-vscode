/**
 * Détecte si le contenu est déjà en HTML ou si c'est du Markdown
 */
const isHtmlContent = (content: string): boolean => {
  // Vérifier la présence de balises HTML communes
  const htmlTags = /<\/?(p|div|br|h[1-6]|ul|ol|li|strong|b|em|i|a|img|table|tr|td|th|blockquote|pre|code)[^>]*>/i;
  return htmlTags.test(content);
};

/**
 * Convertit le contenu Markdown Azure DevOps en HTML ou retourne le HTML tel quel
 * Supporte les éléments de base du Markdown utilisés dans Azure DevOps
 */
export const convertMarkdownToHtml = (content: string): string => {
  if (!content) return '';

  // Si le contenu est déjà en HTML, le retourner tel quel
  if (isHtmlContent(content)) {
    return content;
  }

  // Sinon, traiter comme du Markdown
  let html = content;

  // Échapper les balises HTML existantes pour éviter les injections
  html = html.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Headers (# ## ###)
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Bold (**text** ou __text__)
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');

  // Italic (*text* ou _text_)
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.*?)_/g, '<em>$1</em>');

  // Code inline (`code`)
  html = html.replace(/`(.*?)`/g, '<code>$1</code>');

  // Links [text](url)
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

  // Images ![alt](url)
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" style="max-width: 100%; height: auto;">');

  // Code blocks ```
  html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

  // Lists - items (- item ou * item)
  html = html.replace(/^\s*[-\*\+]\s+(.*$)/gim, '<li>$1</li>');
  
  // Wrap consecutive <li> in <ul>
  html = html.replace(/(<li>.*<\/li>)/gs, (match) => {
    return '<ul>' + match + '</ul>';
  });

  // Numbered lists (1. item)
  html = html.replace(/^\s*\d+\.\s+(.*$)/gim, '<li>$1</li>');
  
  // Tables (basic support)
  html = html.replace(/\|(.+)\|/g, (match, content) => {
    const cells = content.split('|').map((cell: string) => `<td>${cell.trim()}</td>`).join('');
    return `<tr>${cells}</tr>`;
  });

  // Blockquotes (> text)
  html = html.replace(/^>\s+(.*$)/gim, '<blockquote>$1</blockquote>');

  // Horizontal rules (--- ou ***)
  html = html.replace(/^---$/gm, '<hr>');
  html = html.replace(/^\*\*\*$/gm, '<hr>');

  // Line breaks (double newline = paragraph)
  html = html.replace(/\n\n/g, '</p><p>');
  html = '<p>' + html + '</p>';

  // Single line breaks
  html = html.replace(/\n/g, '<br>');

  // Clean up empty paragraphs
  html = html.replace(/<p><\/p>/g, '');
  html = html.replace(/<p>\s*<\/p>/g, '');

  return html;
};

/**
 * Nettoie et sécurise le contenu HTML provenant d'Azure DevOps
 */
export const sanitizeHtml = (html: string): string => {
  if (!html) return '';
  
  // Liste des balises autorisées (sécurisées)
  const allowedTags = [
    'p', 'br', 'div', 'span',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'strong', 'b', 'em', 'i', 'u',
    'ul', 'ol', 'li',
    'a', 'img',
    'table', 'tr', 'td', 'th', 'tbody', 'thead',
    'blockquote', 'pre', 'code',
    'hr'
  ];

  // Supprimer les balises potentiellement dangereuses
  let cleaned = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  cleaned = cleaned.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
  cleaned = cleaned.replace(/on\w+="[^"]*"/gi, ''); // Supprimer les événements onclick, etc.
  
  return cleaned;
};