import * as vscode from 'vscode';

export interface AzureDevOpsPullRequest {
  pullRequestId: number;
  title: string;
  url: string;
  createdBy: string;
  status: string;
}

export class AzureDevOpsPullRequestTreeItem extends vscode.TreeItem {
  constructor(
    public readonly pr: AzureDevOpsPullRequest,
  ) {
    super(`#${pr.pullRequestId} - ${pr.title}`, vscode.TreeItemCollapsibleState.None);
    this.description = pr.createdBy;
    this.tooltip = new vscode.MarkdownString(
      `${pr.status}  \n#${pr.pullRequestId} - ${pr.title}  \n${pr.url}`,
    );
    this.iconPath = (function () {
      if (pr.status === 'active') {
        return new vscode.ThemeIcon('git-pull-request');
      } else if (pr.status === 'completed') {
        return new vscode.ThemeIcon('git-merge');
      } else if (pr.status === 'abandoned') {
        return new vscode.ThemeIcon('git-pull-request-closed');
      }
    })();
    this.contextValue = 'azureDevOpsPullRequest';

    // Commande à exécuter lors du clic (fenêtre unique)
    this.command = {
      command: 'adoBoards.azureDevOpsPullRequest.previewSingle',
      title: 'Preview Pull Request',
      arguments: [this]
    };
  }
}
