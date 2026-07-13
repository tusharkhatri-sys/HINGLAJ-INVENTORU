'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Save, Loader2, AlertCircle, CheckCircle2, Box } from 'lucide-react'
import Link from 'next/link'
import { supabase } from '@/utils/supabase/client'

type Category = 'Battery' | 'Display/Glass' | 'Other'

export default function AddStockPage() {
  const router = useRouter()
  
  const [category, setCategory] = useState<Category>('Battery')
  const [model, setModel] = useState('')
  const [device, setDevice] = useState('')
  const [location, setLocation] = useState('')
  const [costPrice, setCostPrice] = useState('')
  const [sellingPrice, setSellingPrice] = useState('')
  const [quantity, setQuantity] = useState('')
  const [minAlert, setMinAlert] = useState('5')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    try {
      setIsSubmitting(true)
      
      const productName = `${device} ${model} ${category === 'Other' ? '' : category}`.trim()
      
      // Auto-generate a unique SKU (Category Initial + Timestamp)
      const catPrefix = category === 'Battery' ? 'BAT' : category === 'Display/Glass' ? 'DIS' : 'OTH'
      const sku = `${catPrefix}-${Date.now().toString().slice(-6)}`

      // 1. Insert Product
      const { data: productData, error: productError } = await supabase
        .from('products')
        .insert({
          name: productName,
          category,
          sku,
          location,
          alert_threshold: Number(minAlert)
        })
        .select()
        .single()

      if (productError) throw productError

      // 2. Insert Batch
      const { error: batchError } = await supabase
        .from('batches')
        .insert({
          product_id: productData.id,
          bought_at: Number(costPrice),
          selling_price: Number(sellingPrice),
          initial_quantity: Number(quantity),
          current_quantity: Number(quantity),
          status: 'Active (Selling First)'
        })

      if (batchError) throw batchError

      setSuccess("Product added successfully!")
      setTimeout(() => {
        router.push('/inventory')
      }, 1000)

    } catch (err: any) {
      setError(err?.message || "An error occurred while saving to Supabase.")
      setIsSubmitting(false)
    }
  }

  return (
    <div className="p-8 max-w-2xl mx-auto font-sans relative">
      <AnimatePresence>
        {success && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-8 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center space-x-3"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span className="font-medium text-sm">{success}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="mb-8 flex items-center">
        <Link href="/inventory">
          <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="w-10 h-10 bg-white border border-slate-200 rounded-full flex items-center justify-center mr-4 text-slate-500 hover:text-slate-900 transition-colors shadow-sm"
          >
            <ArrowLeft className="w-5 h-5" />
          </motion.button>
        </Link>
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Rapid Entry Form</h2>
          <p className="text-slate-500 mt-1">Quickly register new items into the vault.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-8 rounded-3xl shadow-[0_4px_20px_rgb(0,0,0,0.02)] border border-slate-100 space-y-6">
        
        {/* Category Toggle */}
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-3 flex items-center">
            <Box className="w-4 h-4 mr-2 text-blue-600" /> Category
          </label>
          <div className="grid grid-cols-3 gap-3">
            {(['Battery', 'Display/Glass', 'Other'] as Category[]).map((cat) => (
              <label 
                key={cat}
                className={`cursor-pointer border-2 rounded-xl py-3 px-2 flex flex-col items-center justify-center text-center transition-all ${
                  category === cat ? 'border-slate-900 bg-slate-50 text-slate-900 font-bold' : 'border-slate-100 hover:border-slate-300 text-slate-500 font-medium'
                }`}
              >
                <input 
                  type="radio" 
                  name="category" 
                  value={cat} 
                  checked={category === cat}
                  onChange={() => setCategory(cat)}
                  className="hidden"
                />
                <span className="text-sm">{cat}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Core Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Model / Product Name</label>
            <input required value={model} onChange={e => setModel(e.target.value)} type="text" placeholder="e.g. BN57" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none transition-all" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Compatible Device</label>
            <input required value={device} onChange={e => setDevice(e.target.value)} type="text" placeholder="e.g. Redmi Note 9" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none transition-all" />
          </div>
        </div>

        {/* Location */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Location (In Shop)</label>
          <input required value={location} onChange={e => setLocation(e.target.value)} type="text" placeholder="e.g. Box 4, Shelf A" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none transition-all" />
        </div>

        <hr className="border-slate-100" />

        {/* Pricing & Stock */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Purchase (₹)</label>
            <input required min="0" value={costPrice} onChange={e => setCostPrice(e.target.value)} type="number" placeholder="0" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none transition-all" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Selling (₹)</label>
            <input required min="0" value={sellingPrice} onChange={e => setSellingPrice(e.target.value)} type="number" placeholder="0" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none transition-all" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Quantity</label>
            <input required min="1" value={quantity} onChange={e => setQuantity(e.target.value)} type="number" placeholder="1" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none transition-all" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Alert At</label>
            <input required min="0" value={minAlert} onChange={e => setMinAlert(e.target.value)} type="number" placeholder="5" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none transition-all" />
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 text-red-700 rounded-xl flex items-start text-sm border border-red-100">
            <AlertCircle className="w-5 h-5 mr-3 shrink-0" />
            {error}
          </div>
        )}

        {/* Submit */}
        <div className="pt-2">
          <motion.button 
            type="submit"
            disabled={isSubmitting}
            whileHover={{ scale: isSubmitting ? 1 : 1.01 }}
            whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
            className="w-full flex justify-center items-center px-8 py-4 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-colors shadow-lg shadow-slate-900/10 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isSubmitting ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Save className="w-5 h-5 mr-2" />}
            {isSubmitting ? 'Adding to Vault...' : 'Save Product & Stock'}
          </motion.button>
        </div>
      </form>
    </div>
  )
}
