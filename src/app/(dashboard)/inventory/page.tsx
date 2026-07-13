'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, Filter, Package, MapPin, Tag, Box, ChevronDown, ChevronUp, Plus, X, Save, CheckCircle2, Pencil } from 'lucide-react'
import Link from 'next/link'
import { supabase } from '@/utils/supabase/client'

interface Batch {
  id: string
  bought_at: number
  selling_price: number
  initial_quantity: number
  current_quantity: number
  status: 'Active (Selling First)' | 'Queued' | 'Depleted'
}

interface Product {
  id: string
  name: string
  sku: string
  location: string
  category: string
  alert_threshold: number
  totalStock: number // Calculated
  currentPrice: number // Calculated from active batch
  batches: Batch[]
}

export default function InventoryPage() {
  const [inventory, setInventory] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('All')
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set())
  
  // Restock Modal State
  const [restockProduct, setRestockProduct] = useState<Product | null>(null)
  const [restockCost, setRestockCost] = useState('')
  const [restockSelling, setRestockSelling] = useState('')
  const [restockQty, setRestockQty] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  // Edit Batch State
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null)
  const [editBatchCost, setEditBatchCost] = useState('')
  const [editBatchSelling, setEditBatchSelling] = useState('')
  const [editBatchQty, setEditBatchQty] = useState('')

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  const fetchInventory = async () => {
    try {
      setLoading(true)
      const { data: productsData, error: productsError } = await supabase
        .from('products')
        .select('*')
        .order('name')
        
      if (productsError) throw productsError
      
      const { data: batchesData, error: batchesError } = await supabase
        .from('batches')
        .select('*')
        .order('created_at', { ascending: true })

      if (batchesError) throw batchesError

      const structuredInventory: Product[] = (productsData || []).map((p: any) => {
        const pBatches = (batchesData || []).filter((b: any) => b.product_id === p.id)
        const totalStock = pBatches.reduce((acc: number, b: any) => acc + Number(b.current_quantity), 0)
        const activeBatch = pBatches.find((b: any) => b.status === 'Active (Selling First)') || pBatches[0]
        const currentPrice = activeBatch ? activeBatch.selling_price : 0

        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          location: p.location || 'Unassigned',
          category: p.category,
          alert_threshold: p.alert_threshold || 5,
          totalStock,
          currentPrice,
          batches: pBatches
        }
      })

      setInventory(structuredInventory)
    } catch (err: any) {
      // error swallowed for production
      setError(err?.message || "Failed to load inventory.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInventory()
  }, [])

  const toggleRow = (id: string) => {
    const newSet = new Set(expandedRows)
    if (newSet.has(id)) newSet.delete(id)
    else newSet.add(id)
    setExpandedRows(newSet)
  }

  const handleSaveBatch = async () => {
    if (!restockProduct) return
    const qty = Number(restockQty)
    const cost = Number(restockCost)
    const selling = Number(restockSelling)

    if (qty <= 0 || cost < 0 || selling < 0) {
      alert('Please enter valid positive numbers.')
      return
    }

    try {
      setIsSaving(true)
      const status = restockProduct.totalStock === 0 ? 'Active (Selling First)' : 'Queued'
      
      const { error } = await supabase
        .from('batches')
        .insert({
          product_id: restockProduct.id,
          bought_at: cost,
          selling_price: selling,
          initial_quantity: qty,
          current_quantity: qty,
          status
        })

      if (error) throw error

      showToast('Batch restocked successfully!')
      setRestockProduct(null)
      setRestockCost('')
      setRestockSelling('')
      setRestockQty('')
      fetchInventory() // Refetch
    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to restock.")
    } finally {
      setIsSaving(false)
    }
  }

  const handleSaveBatchEdit = async () => {
    if (!editingBatch) return
    const qty = Number(editBatchQty)
    const cost = Number(editBatchCost)
    const selling = Number(editBatchSelling)

    if (qty < 0 || cost < 0 || selling < 0) {
      alert('Please enter valid non-negative numbers.')
      return
    }

    try {
      setIsSaving(true)
      
      const { error } = await supabase
        .from('batches')
        .update({
          bought_at: cost,
          selling_price: selling,
          current_quantity: qty,
          status: qty === 0 ? 'Depleted' : 'Active (Selling First)'
        })
        .eq('id', editingBatch.id)

      if (error) throw error

      showToast('Batch updated successfully!')
      setEditingBatch(null)
      fetchInventory() 
    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to update batch.")
    } finally {
      setIsSaving(false)
    }
  }

  // Filter logic
  const filteredInventory = inventory.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase()) || 
                          item.sku.toLowerCase().includes(search.toLowerCase())
    let matchesStatus = true
    if (filterStatus === 'In Stock') matchesStatus = item.totalStock > 10
    if (filterStatus === 'Low Stock') matchesStatus = item.totalStock > 0 && item.totalStock <= 10
    if (filterStatus === 'Out of Stock') matchesStatus = item.totalStock === 0
    return matchesSearch && matchesStatus
  })

  return (
    <div className="p-8 max-w-7xl mx-auto font-sans relative">
      
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-8 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center space-x-3"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span className="font-medium text-sm">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ERROR STATE */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-6 py-4 rounded-2xl flex items-center shadow-sm">
          <X className="w-5 h-5 mr-3 shrink-0" />
          <p className="font-medium text-sm">{error}</p>
        </div>
      )}

      {/* RESTOCK MODAL */}
      <AnimatePresence>
        {restockProduct && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: -20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-lg text-slate-900">
                  Add New Stock Batch
                </h3>
                <button onClick={() => setRestockProduct(null)} className="text-slate-400 hover:text-slate-600 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6">
                <p className="text-sm font-medium text-blue-600 mb-6 bg-blue-50 p-3 rounded-xl border border-blue-100">
                  Product: {restockProduct.name}
                </p>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Quantity Received</label>
                    <input 
                      type="number" min="1"
                      value={restockQty} onChange={e => setRestockQty(e.target.value)}
                      placeholder="0"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all text-slate-900 font-medium"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Purchase Cost (₹)</label>
                      <input 
                        type="number" min="0"
                        value={restockCost} onChange={e => setRestockCost(e.target.value)}
                        placeholder="0"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all text-slate-900 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Selling Price (₹)</label>
                      <input 
                        type="number" min="0"
                        value={restockSelling} onChange={e => setRestockSelling(e.target.value)}
                        placeholder="0"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all text-slate-900 font-medium"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-8 flex items-center justify-end space-x-3">
                  <button onClick={() => setRestockProduct(null)} className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
                    Cancel
                  </button>
                  <button 
                    onClick={handleSaveBatch}
                    disabled={isSaving}
                    className="flex items-center px-6 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-xl shadow-md hover:bg-slate-800 transition-colors disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : <><Save className="w-4 h-4 mr-2" /> Save Batch</>}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EDIT BATCH MODAL */}
      <AnimatePresence>
        {editingBatch && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: -20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-lg text-slate-900">
                  Edit Batch
                </h3>
                <button onClick={() => setEditingBatch(null)} className="text-slate-400 hover:text-slate-600 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6">
                <p className="text-sm font-medium text-amber-600 mb-6 bg-amber-50 p-3 rounded-xl border border-amber-100">
                  Editing Batch #{editingBatch.id.slice(0, 8)}...
                </p>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Remaining Quantity</label>
                    <input 
                      type="number" min="0"
                      value={editBatchQty} onChange={e => setEditBatchQty(e.target.value)}
                      placeholder="0"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all text-slate-900 font-medium"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Purchase Cost (₹)</label>
                      <input 
                        type="number" min="0"
                        value={editBatchCost} onChange={e => setEditBatchCost(e.target.value)}
                        placeholder="0"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all text-slate-900 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Selling Price (₹)</label>
                      <input 
                        type="number" min="0"
                        value={editBatchSelling} onChange={e => setEditBatchSelling(e.target.value)}
                        placeholder="0"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none transition-all text-slate-900 font-medium"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-8 flex items-center justify-end space-x-3">
                  <button onClick={() => setEditingBatch(null)} className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
                    Cancel
                  </button>
                  <button 
                    onClick={handleSaveBatchEdit}
                    disabled={isSaving}
                    className="flex items-center px-6 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-xl shadow-md hover:bg-slate-800 transition-colors disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : <><Save className="w-4 h-4 mr-2" /> Save Changes</>}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Section */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Master Inventory Stock</h2>
          <p className="text-slate-500 mt-1 flex items-center">
            <Package className="w-4 h-4 mr-2" />
            {inventory.length} Unique Products
          </p>
        </div>
        
        <Link href="/inventory/add">
          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            className="flex items-center px-5 py-2.5 bg-slate-900 text-white font-medium rounded-xl hover:bg-slate-800 transition-colors shadow-sm"
          >
            <Plus className="w-5 h-5 mr-2" />
            Add New Stock
          </motion.button>
        </Link>
      </div>

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-[0_4px_20px_rgb(0,0,0,0.02)] border border-slate-100 flex flex-col md:flex-row gap-4 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
          <input 
            type="text"
            placeholder="Search by product name or SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-slate-50/50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>
        <div className="relative md:w-64">
          <Filter className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
          <select 
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-slate-50/50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none appearance-none transition-all text-sm text-slate-900"
          >
            <option value="All">All Statuses</option>
            <option value="In Stock">In Stock (&gt;10)</option>
            <option value="Low Stock">Low Stock (1-10)</option>
            <option value="Out of Stock">Out of Stock (0)</option>
          </select>
          <ChevronDown className="absolute right-4 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100 overflow-hidden min-h-[400px]">
        {/* Table Header */}
        <div className="grid grid-cols-12 gap-4 px-6 py-4 bg-slate-50/50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider">
          <div className="col-span-3">Product details</div>
          <div className="col-span-3">Location</div>
          <div className="col-span-2">Total Stock</div>
          <div className="col-span-2">Current Price</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map((i) => (
              <div key={i} className="px-6 py-5 flex space-x-4 animate-pulse">
                <div className="w-10 h-10 bg-slate-200 rounded-xl"></div>
                <div className="flex-1 space-y-3 py-1">
                  <div className="h-4 bg-slate-200 rounded w-1/4"></div>
                  <div className="h-3 bg-slate-100 rounded w-1/6"></div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Table Body */
          <div className="divide-y divide-slate-100">
            {filteredInventory.map((product) => (
              <div key={product.id} className="flex flex-col">
                {/* Main Row */}
                <div className="grid grid-cols-12 gap-4 px-6 py-5 items-center hover:bg-slate-50/50 transition-colors">
                  
                  {/* Product Name & SKU */}
                  <div className="col-span-3 flex items-center space-x-4">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                      <Box className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-900 line-clamp-1">{product.name}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">{product.sku}</p>
                    </div>
                  </div>
                  
                  {/* Location */}
                  <div className="col-span-3 flex items-center text-sm text-slate-600">
                    <MapPin className="w-4 h-4 mr-2 text-slate-400 shrink-0" />
                    {product.location}
                  </div>
                  
                  {/* Total Stock */}
                  <div className="col-span-2">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border
                      ${product.totalStock > product.alert_threshold ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 
                        product.totalStock > 0 ? 'bg-amber-50 text-amber-700 border-amber-200' : 
                        'bg-red-50 text-red-700 border-red-200'}
                    `}>
                      {product.totalStock} units
                    </span>
                  </div>
                  
                  {/* Current Price */}
                  <div className="col-span-2 flex items-center text-sm font-semibold text-slate-900">
                    <Tag className="w-4 h-4 mr-1.5 text-slate-400" />
                    ₹{product.currentPrice.toLocaleString()}
                  </div>
                  
                  {/* Actions */}
                  <div className="col-span-2 flex justify-end space-x-2">
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setRestockProduct(product)}
                      className="flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                    >
                      Restock <Plus className="w-3 h-3 ml-1" />
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={() => toggleRow(product.id)}
                      className={`flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border
                        ${expandedRows.has(product.id) 
                          ? 'bg-slate-100 text-slate-800 border-slate-200' 
                          : 'bg-white text-blue-600 border-blue-100 hover:bg-blue-50'}
                      `}
                    >
                      Batches {expandedRows.has(product.id) ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />}
                    </motion.button>
                  </div>
                </div>

                {/* Expandable Batch Area */}
                <AnimatePresence>
                  {expandedRows.has(product.id) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden bg-slate-50/80 border-t border-slate-100"
                    >
                      <div className="px-6 py-6 border-l-4 border-blue-500">
                        <h5 className="text-sm font-semibold text-slate-800 mb-4 flex items-center">
                          FIFO Batch Breakdown
                          <span className="ml-3 px-2 py-0.5 bg-slate-200 text-slate-600 text-[10px] uppercase tracking-wider rounded-md">Selling Oldest First</span>
                        </h5>
                        <div className="space-y-3">
                          {product.batches.length === 0 ? (
                            <p className="text-sm text-slate-500">No batches available.</p>
                          ) : (
                            product.batches.map((batch, index) => (
                              <div key={batch.id} className="flex items-center justify-between p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
                                <div className="flex items-center space-x-6">
                                  <span className="text-sm font-semibold text-slate-900 w-24">Batch #{String(index + 1).padStart(3, '0')}</span>
                                  <div className="flex flex-col">
                                    <span className="text-[11px] text-slate-400 uppercase font-medium tracking-wide">Bought At</span>
                                    <span className="text-sm text-slate-700">₹{Number(batch.bought_at).toLocaleString()}</span>
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-[11px] text-slate-400 uppercase font-medium tracking-wide">Selling At</span>
                                    <span className="text-sm font-semibold text-blue-600">₹{Number(batch.selling_price).toLocaleString()}</span>
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-[11px] text-slate-400 uppercase font-medium tracking-wide">Remaining</span>
                                    <span className="text-sm font-semibold text-slate-900">{batch.current_quantity} units</span>
                                  </div>
                                </div>
                                
                                <div>
                                  <span className={`px-2.5 py-1 text-xs font-semibold rounded-full mr-3
                                    ${batch.status === 'Active (Selling First)' ? 'bg-emerald-100 text-emerald-700' :
                                      batch.status === 'Queued' ? 'bg-blue-100 text-blue-700' :
                                      'bg-slate-100 text-slate-500'}
                                  `}>
                                    {batch.status}
                                  </span>
                                  <button
                                    onClick={() => {
                                      setEditingBatch(batch)
                                      setEditBatchQty(batch.current_quantity.toString())
                                      setEditBatchCost(batch.bought_at.toString())
                                      setEditBatchSelling(batch.selling_price.toString())
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors inline-flex align-middle"
                                    title="Edit Batch"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
            
            {filteredInventory.length === 0 && (
              <div className="p-12 text-center">
                <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-lg font-medium text-slate-900">No products found</h3>
                <p className="text-slate-500 mt-1">Try adjusting your search or filters.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
