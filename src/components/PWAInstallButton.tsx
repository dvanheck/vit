import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalDialog } from './ModalDialog';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Install Kachow as a standalone desktop or mobile app"
        className="flex w-full items-center justify-between rounded-md border border-[#252C38] bg-[#131820] px-2.5 py-1.5 text-xs font-medium text-[#E5A93C] transition-colors hover:border-[#394356] hover:bg-[#19202B] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
      >
        <span className="flex items-center gap-2">
          <Download className="h-3.5 w-3.5" />
          <span>Install Kachow</span>
        </span>
        <span className="font-mono text-[10.5px] text-[#7A8496]">PWA</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Install Kachow on your iPhone or iPad home screen"
          className="flex w-full items-center justify-between rounded-md border border-[#252C38] bg-[#131820] px-2.5 py-1.5 text-xs font-medium text-[#CBD2DE] transition-colors hover:border-[#394356] hover:text-[#F4F6F9] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
        >
          <span className="flex items-center gap-2">
            <Smartphone className="h-3.5 w-3.5 text-[#E5A93C]" />
            <span>Install on iOS</span>
          </span>
        </button>

        <ModalDialog
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install Kachow on iOS"
          titleId="ios-pwa-guide-title"
          icon={<Smartphone className="h-4 w-4 text-[#E5A93C]" />}
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-[#9BA4B5]">
            <p>Add Kachow to your home screen for a full-screen standalone app experience:</p>
            <ol className="list-decimal space-y-1.5 pl-4 text-[#DCE1EA]">
              <li>
                Tap the <span className="font-semibold text-[#F4F6F9]">Share</span> button in Safari.
              </li>
              <li>
                Scroll down and tap{' '}
                <span className="font-semibold text-[#F4F6F9]">Add to Home Screen</span>.
              </li>
              <li>
                Confirm <span className="font-mono text-[#E5A93C]">Kachow</span> to finish.
              </li>
            </ol>
            <div className="pt-2">
              <button
                type="button"
                title="Close install guide (Esc)"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-md bg-[#E5A93C] py-2 text-xs font-semibold text-[#111317] transition-colors hover:bg-[#EDB857]"
              >
                Got it
              </button>
            </div>
          </div>
        </ModalDialog>
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-12 right-4 z-40 flex items-center gap-2 rounded-md border border-[#5B4521] bg-[#1E180D] px-3 py-1.5 font-mono text-xs text-[#F4C874] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline — using cached workspace</span>
    </div>
  );
}
