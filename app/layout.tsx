import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "일죽방방 · 우리 동네 이야기", description: "일죽 구석구석, 소식과 생활 정보를 한곳에", icons: { icon: "/icon.png", apple: "/icon.png" } };
export default function RootLayout({children}: {children: React.ReactNode}) { return <html lang="ko"><body>{children}</body></html> }
