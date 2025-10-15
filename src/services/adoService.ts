/**
 * Récupère les pull requests Azure DevOps liées à un work item.
 * @param workItem Relations du work item
 * @returns Tableau de PR Azure DevOps
 */
export const getAzureDevOpsPullRequests = async (workItem: any): Promise<import('../treeDataProvider/AzureDevOpsPullRequestTreeItem').AzureDevOpsPullRequest[]> => {
  const { serverUrl, projectId, adoPersonalAccessToken } = getSettings();
  const relations = workItem.relations || [];
  const prLinks = relations.filter((rel: any) => rel.rel === 'ArtifactLink' && (rel.url?.startsWith('vstfs:///Git/PullRequest') || rel.url?.startsWith('vstfs:///Git/PullRequestId')));
  
  console.log('Found PR links:', prLinks.map((rel: any) => rel.url));
  
  const prDetails: Array<{projectId: string, repoId: string, prId: string}> = prLinks.map((rel: any) => {
    // Format: vstfs:///Git/PullRequestId/{projectId}%2f{repoId}%2f{prId}
    // Les IDs peuvent être des GUIDs avec des tirets
    const match = rel.url.match(/PullRequest(?:Id)?\/([a-f0-9-]+)%2f([a-f0-9-]+)%2f(\d+)/i);
    console.log('Trying to match URL:', rel.url, 'Result:', match);
    return match ? { projectId: match[1], repoId: match[2], prId: match[3] } : null;
  }).filter(Boolean);
  
  console.log('Parsed PR details:', prDetails);
  
  if (!prDetails.length) return [];

  // Appel à l'API Azure DevOps pour récupérer les PR
  const results: import('../treeDataProvider/AzureDevOpsPullRequestTreeItem').AzureDevOpsPullRequest[] = [];
  for (const detail of prDetails) {
    const apiUrl = `${serverUrl}/${detail.projectId}/_apis/git/repositories/${detail.repoId}/pullrequests/${detail.prId}?api-version=7.1-preview.1`;
    console.log('Calling API:', apiUrl);
    
    const response = await fetch(apiUrl, {
      headers: {
        Authorization: `Basic ${Buffer.from(':' + adoPersonalAccessToken).toString('base64')}`,
        Accept: 'application/json',
      },
    });
    
    console.log('API Response status:', response.status);
    
    if (response.ok) {
      const pr = await response.json() as any;
      console.log('PR data:', pr);
      // Construire l'URL web de la PR à partir des données disponibles
      const webUrl = pr._links?.web?.href || 
                    `${serverUrl}/${detail.projectId}/_git/${pr.repository?.name}/pullrequest/${pr.pullRequestId}` ||
                    pr.url || '';
      
      console.log('PR Web URL:', webUrl);
      
      results.push({
        pullRequestId: pr.pullRequestId,
        title: pr.title,
        url: webUrl,
        createdBy: pr.createdBy?.displayName || '',
        status: pr.status,
      });
    } else {
      console.error('Failed to fetch PR:', response.status, await response.text());
    }
  }
  return results;
};
import * as azdev from 'azure-devops-node-api';
import { CoreApi } from 'azure-devops-node-api/CoreApi';
import { TeamContext } from 'azure-devops-node-api/interfaces/CoreInterfaces';
import { TimeFrame } from 'azure-devops-node-api/interfaces/WorkInterfaces';
import {
  WorkItemExpand,
  CommentExpandOptions,
  WorkItemTypeStateColors,
} from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces';
import { ProfileApi } from 'azure-devops-node-api/ProfileApi';
import { WorkApi } from 'azure-devops-node-api/WorkApi';
import { WorkItemTrackingApi } from 'azure-devops-node-api/WorkItemTrackingApi';
import type { TreeItemData } from '../treeDataProvider/BoardTreeDataProvider';
import { getSettings } from '../utils';

interface AdoApi {
  workApi: WorkApi;
  coreApi: CoreApi;
  workItemTrackingApi: WorkItemTrackingApi;
  profileApi?: ProfileApi;
}

let _apiPromise: Promise<AdoApi> | null = null;

const getApis = async () => {
  if (!_apiPromise) {
    _apiPromise = _getApis();
  }
  return _apiPromise;
};

const _getApis: () => Promise<AdoApi> = async () => {
  console.log('Creating ADO connection...');

  const { adoPersonalAccessToken, serverUrl } = getSettings();
  const authHandler = azdev.getPersonalAccessTokenHandler(adoPersonalAccessToken);
  const connection = new azdev.WebApi(serverUrl, authHandler);
  const workApi = await connection.getWorkApi();
  const coreApi = await connection.getCoreApi();
  const workItemTrackingApi = await connection.getWorkItemTrackingApi();

  /**
   * Please note that some API's (e.g. ProfileApi) can't be hit at the org level,
   * and has to be hit at the deployment level, so url should be structured
   * like https://vssps.dev.azure.com/{yourorgname}
   *
   * @see https://github.com/microsoft/azure-devops-node-api?tab=readme-ov-file#create-a-connection
   */
  let profileApi;
  if (serverUrl.startsWith('https://dev.azure.com')) {
    const vsspsServerUrl = serverUrl.replace('https://dev.azure.com', 'https://vssps.dev.azure.com');
    const vsspsConnection = new azdev.WebApi(vsspsServerUrl, authHandler);
    profileApi = await vsspsConnection.getProfileApi();
  } else {
    try {
      profileApi = await connection.getProfileApi();
    } catch (error) {
      console.error('Error getting profile api', error);
    }
  }

  return { workApi, coreApi, workItemTrackingApi, profileApi };
};

export const getTeams = async (mine = false) => {
  const { projectId } = getSettings();
  const { coreApi } = await getApis();
  return coreApi.getTeams(projectId, mine);
};

export const getIterations = async (teamContext: TeamContext, current = false) => {
  const { workApi } = await getApis();
  const iterations = (await workApi.getTeamIterations(teamContext)) || [];
  if (current) {
    const currentIteration = iterations.filter((i) => i.attributes?.timeFrame === TimeFrame.Current);
    return currentIteration.length ? currentIteration : iterations;
  }
  return iterations.reverse();
};

export const getWorkItemTypeStateColors: () => Promise<WorkItemTypeStateColors[]> = async () => {
  const { projectId } = getSettings();
  const { workItemTrackingApi } = await getApis();
  const workItemTypes = await workItemTrackingApi.getWorkItemTypes(projectId);
  return workItemTypes.map(({ name, states }) => ({
    workItemTypeName: name,
    stateColors: states,
  }));
};

export const getTaskBoardColumns = async (teamContext: TeamContext) => {
  const { workApi } = await getApis();
  const { columns = [] } = await workApi.getColumns(teamContext);
  return columns;
};

export const getTreeWorkItems = async (teamContext: TeamContext, iterationId: string): Promise<TreeItemData[]> => {
  const { workApi, workItemTrackingApi } = await getApis();

  const workItemRelations = (await workApi.getIterationWorkItems(teamContext, iterationId)).workItemRelations || [];
  const ids = workItemRelations.map((w) => w.target?.id).filter((id) => typeof id !== 'undefined');
  const workItems = await workItemTrackingApi.getWorkItems(ids, undefined, undefined, WorkItemExpand.All);

  const findItem = (id: number) => {
    const workItem = workItems.find((w) => w.id === id);
    if (!workItem) {
      console.warn(`Work item ${id} not found`);
    }
    return workItem;
  };

  const findChildren = (parentId: number): TreeItemData[] | undefined => {
    return workItemRelations.reduce<TreeItemData[]>((prev, { source, target }) => {
      const id = target?.id;
      const item = id && findItem(id);
      return source?.id === parentId && item ? [...prev, { id, item }] : prev;
    }, []);
  };

  return workItemRelations.reduce<TreeItemData[]>((prev, { rel, target }) => {
    const id = target?.id;
    const item = id && findItem(id);
    return rel === null && item ? [...prev, { id, item, children: findChildren(id) }] : prev;
  }, []);
};

export const updateWorkItemState = async (id: number, state: string) => {
  const { workItemTrackingApi } = await getApis();
  const patchDocument = [{ op: 'add', path: '/fields/System.State', value: state }];
  return workItemTrackingApi.updateWorkItem(undefined, patchDocument, id);
};

export const createSubtask = async (parentId: number, title: string) => {
  const { serverUrl, projectId } = getSettings();
  const { workItemTrackingApi } = await getApis();

  const parent = await workItemTrackingApi.getWorkItem(parentId);
  const areaPath = parent.fields?.['System.AreaPath'];
  const iterationPath = parent.fields?.['System.IterationPath'];

  const payLoad = [
    { op: 'add', path: '/fields/System.Title', value: title },
    { op: 'add', path: '/fields/System.AreaPath', value: areaPath },
    { op: 'add', path: '/fields/System.IterationPath', value: iterationPath },
    {
      op: 'add',
      path: '/relations/-',
      value: {
        rel: 'System.LinkTypes.Hierarchy-Reverse',
        url: `${serverUrl}/${projectId}/_workitems/edit/${parentId}`,
      },
    },
  ];

  return workItemTrackingApi.createWorkItem(undefined, payLoad, projectId, 'Task');
};

export const deleteWorkItem = async (id: number) => {
  const { workItemTrackingApi } = await getApis();
  return workItemTrackingApi.deleteWorkItem(id);
};

export const getWorkItems = async (ids: number[]) => {
  const { workItemTrackingApi } = await getApis();
  return workItemTrackingApi.getWorkItems(ids);
};

export const getWorkItemComments = async (id: number) => {
  const { projectId } = getSettings();
  const { workItemTrackingApi } = await getApis();
  return workItemTrackingApi.getComments(
    projectId,
    id,
    undefined,
    undefined,
    undefined,
    CommentExpandOptions.RenderedText,
  );
};

export const getCurrentUser = async () => {
  const { profileApi } = await getApis();
  if (!profileApi) {
    throw new Error('Profile API not available');
  }
  return profileApi.getProfile('me');
};

export const assignUserToWorkItem = async (userName: string, workItemId: number) => {
  const { workItemTrackingApi } = await getApis();
  const patchDocument = [
    {
      op: 'add',
      path: '/fields/System.AssignedTo',
      value: userName,
    },
  ];
  return workItemTrackingApi.updateWorkItem({}, patchDocument, workItemId);
};
