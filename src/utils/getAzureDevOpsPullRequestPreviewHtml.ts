import { getSettings } from './getSettings';
import { convertMarkdownToHtml, sanitizeHtml } from './markdownConverter';
import type { AzureDevOpsPullRequest } from '../treeDataProvider/AzureDevOpsPullRequestTreeItem';

export const getAzureDevOpsPullRequestPreviewHtml = async (pr: AzureDevOpsPullRequest): Promise<string> => {
  const { adoPersonalAccessToken, serverUrl } = getSettings();
  
  // Récupérer les détails complets de la PR via l'API
  const [projectId, repoId] = extractProjectAndRepoFromUrl(pr.url);
  let prDetails: any = {};
  let prComments: any[] = [];
  
  if (projectId && repoId) {
    try {
      // Récupérer les détails de la PR
      const prUrl = `${serverUrl}/${projectId}/_apis/git/repositories/${repoId}/pullrequests/${pr.pullRequestId}?api-version=7.1-preview.1`;
      const prResponse = await fetch(prUrl, {
        headers: {
          Authorization: `Basic ${Buffer.from(':' + adoPersonalAccessToken).toString('base64')}`,
          Accept: 'application/json',
        },
      });
      
      if (prResponse.ok) {
        prDetails = await prResponse.json();
      }
      
      // Récupérer les commentaires/threads de la PR
      const threadsUrl = `${serverUrl}/${projectId}/_apis/git/repositories/${repoId}/pullrequests/${pr.pullRequestId}/threads?api-version=7.1-preview.1`;
      const threadsResponse = await fetch(threadsUrl, {
        headers: {
          Authorization: `Basic ${Buffer.from(':' + adoPersonalAccessToken).toString('base64')}`,
          Accept: 'application/json',
        },
      });
      
      if (threadsResponse.ok) {
        const threadsData = await threadsResponse.json() as any;
        prComments = threadsData.value || [];
      }
    } catch (error) {
      console.error('Error fetching PR details:', error);
    }
  }

  const title = `PR #${pr.pullRequestId} - ${pr.title}`;
  const rawDescription = prDetails.description || '';
  const description = sanitizeHtml(convertMarkdownToHtml(rawDescription));
  const status = pr.status;
  const createdBy = pr.createdBy;
  const creationDate = prDetails.creationDate ? new Date(prDetails.creationDate).toLocaleString() : '';
  const sourceRef = prDetails.sourceRefName?.replace('refs/heads/', '') || '';
  const targetRef = prDetails.targetRefName?.replace('refs/heads/', '') || '';
  const reviewers = prDetails.reviewers || [];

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
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background: var(--vscode-editor-background);
          color: var(--vscode-editor-foreground);
        }
        h1 {
          color: var(--vscode-editor-foreground);
        }
        h2 { 
          border-bottom: 1px solid var(--vscode-panel-border); 
          padding-bottom: 8px; 
          color: var(--vscode-textLink-foreground);
        }
        .pr-info { 
          background: var(--vscode-editor-inactiveSelectionBackground); 
          padding: 16px; 
          border-radius: 4px; 
          margin-bottom: 16px; 
          border: 1px solid var(--vscode-panel-border);
        }
        .pr-status { 
          display: inline-block; 
          padding: 4px 8px; 
          border-radius: 4px; 
          font-weight: bold; 
          color: white;
        }
        .status-active { background-color: #28a745; }
        .status-completed { background-color: #6f42c1; }
        .status-abandoned { background-color: #dc3545; }
        .reviewer { 
          display: inline-block; 
          margin: 4px 8px 4px 0; 
          padding: 4px 8px; 
          background: var(--vscode-button-secondaryBackground); 
          color: var(--vscode-button-secondaryForeground);
          border-radius: 16px; 
          font-size: 14px;
          border: 1px solid var(--vscode-panel-border);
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
        .branch-info {
          font-family: 'Consolas', 'Monaco', monospace;
          background: var(--vscode-textCodeBlock-background);
          color: var(--vscode-editor-foreground);
          padding: 8px;
          border-radius: 4px;
          margin: 8px 0;
          border: 1px solid var(--vscode-panel-border);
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
        img {
          max-width: 100%;
          border: 1px solid var(--vscode-panel-border);
          border-radius: 4px;
        }
      </style>
      <title>${title}</title>
  </head>
  <body>
      <h1>${title}</h1>
      
      <div class="pr-info">
        <div><strong>Statut:</strong> 
          <span class="pr-status status-${status}">${status.toUpperCase()}</span>
        </div>
        <div><strong>Créé par:</strong> ${createdBy}</div>
        ${creationDate ? `<div><strong>Créé le:</strong> ${creationDate}</div>` : ''}
        
        ${sourceRef && targetRef ? `
        <div class="branch-info">
          <strong>Branches:</strong> ${sourceRef} → ${targetRef}
        </div>` : ''}
        
        ${reviewers.length ? `
        <div><strong>Reviewers:</strong><br>
          ${reviewers.map((r: any) => `<span class="reviewer">${r.displayName || r.uniqueName}</span>`).join('')}
        </div>` : ''}
      </div>

      ${description ? `<h2>Description</h2><div>${description}</div>` : ''}
      
      <h2>Commentaires</h2>
      ${
        prComments.length
          ? prComments
              .filter(thread => thread.comments && thread.comments.length > 0)
              .map(thread => 
                thread.comments.map((comment: any) => `
                  <div class="comment">
                    <p>
                      <strong>${comment.author?.displayName || 'Utilisateur'}</strong>
                      <span>${comment.publishedDate ? new Date(comment.publishedDate).toLocaleString() : ''}</span>
                    </p>
                    <div>${comment.content || ''}</div>
                  </div>
                `).join('')
              ).join('')
          : '<p>Aucun commentaire disponible</p>'
      }
  </body>
</html>`;
};

function extractProjectAndRepoFromUrl(url: string): [string?, string?] {
  // Extraire projectId et repoId depuis une URL Azure DevOps
  // Format: https://dev.azure.com/{org}/{project}/_git/{repo}/pullrequest/{id}
  const match = url.match(/https:\/\/dev\.azure\.com\/[^\/]+\/([^\/]+)\/_git\/([^\/]+)\/pullrequest\/\d+/);
  if (match) {
    return [match[1], match[2]];
  }
  
  // Format alternatif avec GUID
  const guidMatch = url.match(/([a-f0-9-]{36}).*repositories\/([a-f0-9-]{36})/i);
  if (guidMatch) {
    return [guidMatch[1], guidMatch[2]];
  }
  
  return [undefined, undefined];
}