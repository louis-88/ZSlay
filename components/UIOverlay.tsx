import React from 'react';

interface UIOverlayProps {
  children: React.ReactNode;
}

const UIOverlay: React.FC<UIOverlayProps> = ({ children }) => {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      {children}
    </div>
  );
};

export default UIOverlay;