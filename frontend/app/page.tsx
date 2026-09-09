import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Features from "@/components/Features";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-slate-100 text-slate-900">
      <Navbar />
      <Hero />
      <Features />
      <Footer />
    </main>
  );
}