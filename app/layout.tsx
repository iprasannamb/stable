import type { Metadata } from "next"
import { Geist_Mono, Manrope } from "next/font/google"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import "./globals.css"

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] })

export const metadata: Metadata = {
  title: { default: "PromptShield AI", template: "%s · PromptShield AI" },
  description: "Red-team your LLM and RAG apps with safe, repeatable attacks mapped to the OWASP Top 10 for LLMs.",
}

// Runs before first paint (no flash): dark theme unless the user chose light; restores the sidebar's collapsed state.
const themeScript = `(function(){try{var d=document.documentElement;if(localStorage.getItem("theme")==="light")d.classList.remove("dark");if(localStorage.getItem("sidebar")==="collapsed")d.dataset.sidebar="collapsed"}catch(e){}})()`

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`dark ${manrope.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster />
      </body>
    </html>
  )
}
