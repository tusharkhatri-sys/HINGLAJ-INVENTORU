'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Settings, Printer, FileText, Save, CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import { supabase } from '@/utils/supabase/client'

export default function SettingsPage() {
  const [printerType, setPrinterType] = useState<'THERMAL' | 'A4'>('THERMAL')
  const [invoiceTerms, setInvoiceTerms] = useState("1. No warranty on physical damage.\n2. Goods once sold will not be returned.\n3. Subject to local jurisdiction.")
  
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    fetchSettings()
  }, [])

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .single()
        
      if (error && error.code !== 'PGRST116') { // PGRST116 means no rows found, which is fine initially
        throw error
      }
      
      if (data) {
        setPrinterType(data.printer_type || 'THERMAL')
        if (data.invoice_terms) {
          setInvoiceTerms(data.invoice_terms)
        }
      }
    } catch (err: any) {
      console.error('Error fetching settings:', err)
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg)
    setTimeout(() => setSuccessMessage(null), 3000)
  }

  const handleSave = async () => {
    setError(null)
    setIsSubmitting(true)
    
    try {
      // Upsert assuming there's only one row we care about (id=1)
      const { error } = await supabase
        .from('settings')
        .upsert({ 
          id: 1, 
          printer_type: printerType, 
          invoice_terms: invoiceTerms,
          updated_at: new Date().toISOString()
        })

      if (error) throw error
      showSuccess('Settings saved to Supabase successfully!')
    } catch (err: any) {
      setError(err?.message || 'Failed to save settings.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <div className="p-8 max-w-4xl mx-auto font-sans relative min-h-screen">
      
      {/* SUCCESS TOAST */}
      <AnimatePresence>
        {successMessage && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -50 }}
            className="fixed top-8 left-1/2 -translate-x-1/2 z-[60] bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center space-x-3"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span className="font-medium text-sm">{successMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HEADER */}
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-slate-900 tracking-tight">System Settings</h2>
        <p className="text-slate-500 mt-1 flex items-center">
          <Settings className="w-4 h-4 mr-2" /> Global configurations for billing and POS.
        </p>
      </div>

      <div className="space-y-6">
        
        {/* PRINTER SETTINGS */}
        <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
          <div className="flex items-center space-x-3 mb-6 border-b border-slate-100 pb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900">Printer Configuration</h3>
              <p className="text-xs text-slate-500">Select the default format for POS invoices.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <button 
              onClick={() => setPrinterType('THERMAL')}
              className={`p-4 rounded-xl border-2 text-left transition-all ${
                printerType === 'THERMAL' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-100 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="font-bold text-slate-900">Thermal Receipt</span>
                {printerType === 'THERMAL' && <CheckCircle2 className="w-5 h-5 text-blue-600" />}
              </div>
              <p className="text-xs text-slate-500">Standard 80mm roll printer, perfect for fast checkout queues.</p>
            </button>

            <button 
              onClick={() => setPrinterType('A4')}
              className={`p-4 rounded-xl border-2 text-left transition-all ${
                printerType === 'A4' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-100 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="font-bold text-slate-900">Standard A4</span>
                {printerType === 'A4' && <CheckCircle2 className="w-5 h-5 text-blue-600" />}
              </div>
              <p className="text-xs text-slate-500">Full-page invoices for detailed B2B wholesale orders.</p>
            </button>
          </div>
        </div>

        {/* INVOICE TERMS */}
        <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
          <div className="flex items-center space-x-3 mb-6 border-b border-slate-100 pb-4">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900">Invoice Terms & Conditions</h3>
              <p className="text-xs text-slate-500">These rules will automatically print at the bottom of every bill.</p>
            </div>
          </div>

          <textarea 
            rows={5}
            value={invoiceTerms}
            onChange={(e) => setInvoiceTerms(e.target.value)}
            className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900 resize-y"
            placeholder="Enter your terms and conditions here..."
          />
        </div>

        {error && (
          <div className="p-4 bg-red-50 text-red-700 rounded-xl flex items-start text-sm border border-red-100">
            <AlertCircle className="w-5 h-5 mr-3 shrink-0" />
            {error}
          </div>
        )}

        {/* SAVE ACTION */}
        <div className="flex justify-end pt-4">
          <motion.button
            whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
            whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
            disabled={isSubmitting}
            onClick={handleSave}
            className="flex items-center px-8 py-3.5 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-colors shadow-lg shadow-slate-900/20 disabled:opacity-70"
          >
            {isSubmitting ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5 mr-2" />}
            {isSubmitting ? 'Saving...' : 'Save All Settings'}
          </motion.button>
        </div>

      </div>
    </div>
  )
}
