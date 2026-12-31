import React from 'react'

export default function layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center overflow-y-auto px-4 py-6 sm:px-6">
      {children}
    </div>
  )
}
