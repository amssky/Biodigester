"use client";

import { useState } from "react";
import Link from "next/link";
import { DashboardHeader } from "@/app/ui/dashboard/dashboard-header";
import { DashboardSidebar } from "@/app/ui/dashboard/dashboard-sidebar";
import { MobileNav } from "@/app/ui/dashboard/mobile.nav";
import { Button } from "@/component/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/component/card";

export default function SettingsPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <DashboardSidebar />
      <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
      <div className="lg:pl-64">
        <DashboardHeader
          title="Pengaturan"
          subtitle="Pengelolaan data Flespi"
          onMenuClick={() => setMobileNavOpen(true)}
        />
        <main className="p-4 lg:p-6">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base">Import data Flespi</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-muted-foreground">
                Tarik data terbaru dan perbarui tampilan dari halaman Data
                Historis. Endpoint ini dibatasi maksimal dua kali dalam lima
                menit secara global.
              </p>
              <Button asChild>
                <Link href="/history">Buka Data Historis</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}
