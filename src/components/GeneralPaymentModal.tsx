import React from 'react';
import { X } from 'lucide-react';
import { GeneralPaymentForm, type PaymentItemType } from './GeneralPaymentForm';
import type {
  CreditPackSpec,
  FeexPayGatewayInfo,
  InvoiceRecord,
  PaymentGatewayReadiness,
  PaymentOrder,
  PlanTierSpec,
} from '../shared/types';

export interface GeneralPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  userEmail?: string | null;
  userName?: string | null;
  defaultCurrency?: 'XOF' | 'EUR' | 'USD';
  itemType?: PaymentItemType;
  selectedPackId?: string;
  selectedPlanId?: string;
  selectedInvoice?: InvoiceRecord;
  selectedModelCatalogId?: string;
  selectedModelName?: string;
  targetedCredits?: number;
  customAmount?: number;
  customLabel?: string;
  customCredits?: number;
  customDescription?: string;
  packs?: CreditPackSpec[];
  plans?: PlanTierSpec[];
  feexpayInfo?: FeexPayGatewayInfo | null;
  paymentReadiness?: PaymentGatewayReadiness;
  treasury?: {
    bankAccountHolder: string | null;
    bankName?: string | null;
    bankIbanMasked: string | null;
    bankBic: string | null;
    cryptoNetwork: string;
    cryptoAddress: string | null;
  };
  onSuccess?: (order: PaymentOrder) => void;
}

export const GeneralPaymentModal: React.FC<GeneralPaymentModalProps> = ({
  isOpen,
  onClose,
  ...formProps
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <GeneralPaymentForm
          {...formProps}
          isModal={true}
          onCancel={onClose}
          onSuccess={(order) => {
            if (formProps.onSuccess) formProps.onSuccess(order);
            onClose();
          }}
        />
      </div>
    </div>
  );
};
