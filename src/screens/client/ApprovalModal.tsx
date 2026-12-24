import { useState } from 'react';
import { ShieldAlert, Check, X } from 'lucide-react';

interface Props {
  adminName: string;
  code: string;
  onApprove: () => void;
  onReject: () => void;
  busy: boolean;
}

export default function ApprovalModal({ adminName, code, onApprove, onReject, busy }: Props) {
  const [decided, setDecided] = useState<'approved' | 'rejected' | null>(null);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm px-4">
      <div className="x-panel x-panel-glow w-full max-w-sm p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/40">
            <ShieldAlert className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <div className="font-orbitron tracking-widest text-amber-200">PAIRING REQUEST</div>
            <div className="text-xs text-cyan-500">Approval required</div>
          </div>
        </div>

        <div className="text-cyan-100 text-sm leading-relaxed">
          <span className="font-semibold text-cyan-300">{adminName}</span> wants to link this device
          as an ADMIN. They will be able to see this device's status and send supported commands.
          You can revoke access at any time.
        </div>

        <div className="mt-4 text-center">
          <div className="x-label">Pairing code</div>
          <div className="font-orbitron text-2xl tracking-[0.3em] text-cyan-200 mt-1">{code}</div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            onClick={() => { setDecided('rejected'); onReject(); }}
            disabled={busy || !!decided}
            className="x-btn x-btn-danger flex items-center justify-center gap-1.5"
          >
            <X className="w-4 h-4" /> Reject
          </button>
          <button
            onClick={() => { setDecided('approved'); onApprove(); }}
            disabled={busy || !!decided}
            className="x-btn x-btn-primary flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" /> Approve
          </button>
        </div>

        {decided && (
          <div className="mt-4 text-center text-cyan-500 text-sm">
            {decided === 'approved' ? 'Approving…' : 'Rejecting…'}
          </div>
        )}
      </div>
    </div>
  );
}
