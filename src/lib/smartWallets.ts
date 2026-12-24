import type { Transaction } from '../types/finance';
import { calculateSummary } from './calculations';
import { hasSalaryMetadata, salaryLedger } from './salaryLedger';

export type SmartWallet = {id:string;name:string;type:string;balance:number;used:number;readOnly:true;metric:'balance'|'spending'};
// Derived exclusively from the existing ledger; no second balance or account storage.
export function smartWalletOverview(transactions:Transaction[]):SmartWallet[]{
  const summary=calculateSummary(transactions,transactions);
  const salary=hasSalaryMetadata(transactions)?salaryLedger(transactions):null;
  const wallet=(id:string,name:string,type:string,balance:number,metric:SmartWallet['metric']='balance'):SmartWallet=>({id,name,type,balance,used:0,readOnly:true,metric});
  return [
    wallet('smart-general','General Cash','Available cash',salary?.general??summary.currentCashBalance),
    wallet('smart-salary-cash','Salary Cash','Salary money in hand',salary?.salary??0),
    wallet('smart-salary-bank','Salary Bank','Remaining tracked salary in bank',salary?.salaryInBank??0),
    wallet('smart-digital','Card & Digital','Tracked spending · not a balance',summary.cardSpend,'spending'),
  ];
}
