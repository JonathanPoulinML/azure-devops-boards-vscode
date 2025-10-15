import { WorkItem } from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces';
import { getSettings } from './getSettings';
import { convertMarkdownToHtml, sanitizeHtml } from './markdownConverter';
import * as adoClient from '../services/adoService';

export const getWorkItemPreviewHtml = async (workItem: WorkItem): Promise<string> => {
  const { adoPersonalAccessToken } = getSettings();
  const id = workItem.id;
  const title = `${id} - ${workItem.fields?.['System.Title']}`;
  
  // Traiter le contenu (HTML ou Markdown) de façon intelligente
  const rawBody = workItem.fields?.['System.Description'] || '';
  const rawAcceptanceCriteria = workItem.fields?.['Microsoft.VSTS.Common.AcceptanceCriteria'] || '';
  
  // Convertir ou nettoyer selon le type de contenu
  const body = sanitizeHtml(convertMarkdownToHtml(rawBody));
  const acceptanceCriteria = sanitizeHtml(convertMarkdownToHtml(rawAcceptanceCriteria));
  
  const commentList = id ? (await adoClient.getWorkItemComments(id)).comments : [];

  return `
<!DOCTYPE html>
<html lang="en">
  <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.2">
      <style>
        body { 
          font-size: 16px; 
          padding-bottom: 32px; 
          background: var(--vscode-editor-background);
          color: var(--vscode-editor-foreground);
        }
        h1, h2 { 
          border-bottom: 1px solid var(--vscode-panel-border); 
          padding-bottom: 8px; 
          color: var(--vscode-textLink-foreground);
        }
        .comment { 
          margin-left: 16px; 
          padding-bottom: 16px; 
          border-bottom: 1px solid var(--vscode-panel-border);
        }
        .comment strong { 
          margin-right: 4px; 
          color: var(--vscode-editor-foreground);
        }
        .comment:last-of-type { border-bottom: none; }
        img {
          max-width: 100%;
          border: 1px solid var(--vscode-panel-border);
          border-radius: 4px;
        }
        code {
          background: var(--vscode-textCodeBlock-background);
          color: var(--vscode-editor-foreground);
          padding: 2px 4px;
          border-radius: 3px;
          font-family: 'Consolas', 'Monaco', monospace;
        }
        pre {
          background: var(--vscode-textCodeBlock-background);
          color: var(--vscode-editor-foreground);
          padding: 12px;
          border-radius: 4px;
          overflow-x: auto;
          border: 1px solid var(--vscode-panel-border);
        }
        pre code {
          background: none;
          padding: 0;
        }
        blockquote {
          margin-left: 0;
          padding-left: 16px;
          border-left: 4px solid var(--vscode-textLink-foreground);
          color: var(--vscode-descriptionForeground);
          font-style: italic;
        }
        ul, ol {
          padding-left: 20px;
        }
        li {
          margin: 4px 0;
        }
        table {
          border-collapse: collapse;
          width: 100%;
          margin: 16px 0;
        }
        th, td {
          border: 1px solid var(--vscode-panel-border);
          padding: 8px;
          text-align: left;
        }
        th {
          background: var(--vscode-editor-inactiveSelectionBackground);
          font-weight: bold;
        }
        hr {
          border: none;
          border-top: 1px solid var(--vscode-panel-border);
          margin: 20px 0;
        }
        a {
          color: var(--vscode-textLink-foreground);
          text-decoration: none;
        }
        a:hover {
          text-decoration: underline;
        }
      </style>
      <title>${title}</title>
      <script>
        document.addEventListener('DOMContentLoaded', () => {
          document.querySelectorAll('img').forEach(img => {
            const url = img.getAttribute('src');
            fetch(url, {
              headers: { Authorization: 'Basic ${btoa(':' + adoPersonalAccessToken)}'}
            })
              .then(response => response.blob())
              .then(blob => {
                const objectURL = URL.createObjectURL(blob);
                img.setAttribute('src', objectURL);
              })
              .catch(error => console.error('Error loading image:', error));
          });
        });
      </script>
  </head>
  <body>
      <h1>${title}</h1>
      ${body ? `<h2>Description</h2> ${body}` : ''}
      ${acceptanceCriteria ? `<h2>Acceptance Criteria</h2> ${acceptanceCriteria}` : ''}
      <h2>Comments</h2>
      ${
        commentList
          ?.map(
            ({ renderedText, createdBy, createdDate }) =>
              `<div class="comment">
                <p>
                  <strong>${createdBy?.displayName}</strong>
                  <span>${createdDate?.toLocaleString()}</span>
                </p>
                ${renderedText}
              </div>`,
          )
          .join('') || 'No comments available'
      }
  </body>
</html>`;
};
