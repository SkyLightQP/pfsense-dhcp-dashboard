import * as React from 'react';
import { cn } from '@/src/lib/utils';

type TabsContextValue = {
  value: string;
  setValue: (next: string) => void;
};

const TabsContext = React.createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const context = React.useContext(TabsContext);
  if (!context) {
    throw new Error('Tabs components must be used within <Tabs>');
  }
  return context;
}

function Tabs({
  value,
  onValueChange,
  className,
  children,
}: {
  value: string;
  onValueChange: (next: string) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const contextValue = React.useMemo(() => ({ value, setValue: onValueChange }), [value, onValueChange]);

  return (
    <TabsContext.Provider value={contextValue}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  );
}

function TabsList({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('inline-flex h-10 items-center rounded-md bg-muted p-1', className)} {...props} />;
}

function TabsTrigger({ value, className, children }: { value: string; className?: string; children: React.ReactNode }) {
  const { value: selected, setValue } = useTabsContext();
  const isActive = selected === value;

  return (
    <button
      onClick={() => setValue(value)}
      className={cn(
        'inline-flex h-8 items-center justify-center rounded-sm px-3 text-sm font-medium transition-colors',
        isActive ? 'bg-card text-foreground shadow' : 'text-muted-foreground hover:text-foreground',
        className,
      )}
      type="button"
    >
      {children}
    </button>
  );
}

function TabsContent({
  value,
  className,
  children,
}: {
  value: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const { value: selected } = useTabsContext();

  if (selected !== value) {
    return null;
  }

  return <div className={cn('mt-4', className)}>{children}</div>;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
