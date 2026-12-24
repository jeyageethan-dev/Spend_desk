/** Manual sync is shared by the header and the Integrations page.
 * The server must confirm the exact cloud revision before success is shown. */
type ManualSyncOptions={
 revision:string;
 isCurrent:()=>boolean;
 send:()=>Promise<{revision?:string;sheets?:string}>;
 refresh:()=>Promise<void>;
 allowUnlinked?:boolean;
};
export async function manualSheetsSync(options:ManualSyncOptions):Promise<string>{
 if(!options.revision||!options.isCurrent())throw Error('Cloud changed');
 const result=await options.send();
 if(!options.isCurrent()||result.revision!==options.revision)throw Error('Cloud changed');
 await options.refresh();
 if(!options.isCurrent())throw Error('Cloud changed');
 if(result.sheets==='synced')return 'Spreadsheet synced.';
 if(result.sheets==='already_synced')return 'Already up to date.';
 if(result.sheets==='disabled'&&options.allowUnlinked)return 'Cloud is up to date. Google Sheets is not linked.';
 throw Error('Sheets sync not confirmed');
}
