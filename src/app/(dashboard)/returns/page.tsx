'use client'

import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertCircle, RotateCcw, ShieldCheck, Box, Search, CheckCircle2, ArrowRightLeft, Banknote, PackagePlus, X, User, FileText, ChevronRight, ChevronDown, Loader2 } from 'lucide-react'
import { supabase } from '@/utils/supabase/client'

// --- Types ---
type Batch = {
  id: string
  boughtAt: number
  sellingAt: number
  quantity: number
  status: 'Active (Selling First)' | 'Queued' | 'Depleted'
}

type Product = {
  id: string
  name: string
  sku: string
  category: string
  batches: Batch[]
  totalStock: number
}

type DefectiveItem = {
  id: string
  product_id: string
  customer_id?: string | null
  batch_id?: string | null
  quantity: number
  reason: string
  resolution_status: string
  created_at: string
  products?: { name: string }
  customers?: { shop_name: string }
}

type BillItem = {
  id: string
  productId: string
  productName: string
  quantityBought: number
  price: number
  warrantyValid: boolean // Hardcoded logic for now (e.g. true if within 30 days)
}

type Bill = {
  id: string
  date: string
  totalAmount: number
  items: BillItem[]
}

type Customer = {
  id: string
  name: string
  phone: string
  bills: Bill[]
}

type RetailSale = {
  id: string
  customerId: string
  date: string
  customerName: string
  mobile: string
  deviceName: string
  items: {
    id: string
    productId: string
    productName: string
    quantityBought: number
    price: number
    hasWarranty: boolean
    daysSinceSale: number
    warrantyValid: boolean
  }[]
}

type TabType = 'DAMAGE' | 'WARRANTY' | 'WALK_IN_WARRANTY' | 'RMA'

export default function ReturnsPage() {
  const [activeTab, setActiveTab] = useState<TabType>('DAMAGE')
  const [isLoading, setIsLoading] = useState(true)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  
  // State Hub
  const [masterInventory, setMasterInventory] = useState<Product[]>([])
  const [defectiveHolding, setDefectiveHolding] = useState<DefectiveItem[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [retailSales, setRetailSales] = useState<RetailSale[]>([])

  // Tab 1: Damage Form State (Cascading)
  const [damageCategory, setDamageCategory] = useState('')
  const [damageProduct, setDamageProduct] = useState('')
  const [damageQty, setDamageQty] = useState('')
  const [damageReason, setDamageReason] = useState('')

  // Tab 2: Warranty Form State (Wholesale B2B)
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [expandedBillId, setExpandedBillId] = useState<string | null>(null)

  // Tab 2.5: Walk-in Warranty State
  const [walkInSearch, setWalkInSearch] = useState('')

  // Tab 3: RMA Resolution State
  const [resolvingItem, setResolvingItem] = useState<DefectiveItem | null>(null)
  const [resolutionType, setResolutionType] = useState<'SAME' | 'DIFFERENT' | 'CASH' | null>(null)
  const [newModelName, setNewModelName] = useState('')
  const [newModelQty, setNewModelQty] = useState('')

  // --- Fetch Data ---
  const fetchData = async () => {
    try {
      setIsLoading(true)
      
      // 1. Fetch Products & Batches
      const { data: pData, error: pError } = await supabase.from('products').select(`
        id, name, sku, category,
        batches (id, bought_at, selling_price, initial_quantity, current_quantity, status)
      `).order('name')
      if (pError) throw pError

      const formattedProducts = (pData || []).map((p: any) => {
        const batches = p.batches || []
        const totalStock = batches.filter((b: any) => b.status !== 'Depleted').reduce((acc: number, b: any) => acc + b.current_quantity, 0)
        return {
          id: p.id,
          name: p.name,
          sku: p.sku || '',
          category: p.category || '',
          batches: batches.map((b: any) => ({
            id: b.id,
            boughtAt: b.bought_at,
            sellingAt: b.selling_price,
            quantity: b.current_quantity,
            status: b.status
          })),
          totalStock
        }
      })
      setMasterInventory(formattedProducts)

      // 2. Fetch Pending RMAs
      const { data: dData, error: dError } = await supabase
        .from('defective_items')
        .select(`
          *,
          products (name),
          customers (shop_name)
        `)
        .eq('resolution_status', 'Pending Supplier RMA')
        .order('created_at', { ascending: false })
      if (dError) throw dError

      setDefectiveHolding(dData || [])

      // 3. Fetch Customers & Sales for Warranty
      const { data: cData, error: cError } = await supabase.from('customers').select(`
        id, contact_name, shop_name, mobile,
        sales (
          id, created_at, total_amount,
          sale_items (
            id, product_id, quantity, price, has_warranty,
            products (name)
          )
        )
      `).order('shop_name')
      if (cError) throw cError

      const formattedCustomers = (cData || []).map((c: any) => {
        const bills: Bill[] = (c.sales || []).map((sale: any) => {
          const saleDate = new Date(sale.created_at)
          const diffTime = Math.abs(new Date().getTime() - saleDate.getTime())
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
          return {
            id: sale.id,
            date: saleDate.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }),
            totalAmount: sale.total_amount,
            items: (sale.sale_items || []).map((item: any) => ({
              id: item.id,
              productId: item.product_id,
              productName: item.products?.name || 'Unknown',
              quantityBought: item.quantity,
              price: item.price,
              warrantyValid: item.has_warranty === true && diffDays <= 180
            }))
          }
        }).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())

        return {
          id: c.id,
          name: c.shop_name,
          phone: c.mobile,
          bills
        }
      })
      setCustomers(formattedCustomers)

      // 4. Fetch Walk-in (Retail) Sales
      const { data: retailData, error: retailError } = await supabase
        .from('sales')
        .select(`
          id, created_at, device_name, customer_id,
          customers (contact_name, mobile),
          sale_items (
            id, product_id, quantity, price, has_warranty,
            products (name)
          )
        `)
        .eq('sale_type', 'retail')
        .order('created_at', { ascending: false })
      if (retailError) throw retailError

      const formattedRetailSales: RetailSale[] = (retailData || []).map((sale: any) => {
        const saleDate = new Date(sale.created_at)
        const diffTime = Math.abs(new Date().getTime() - saleDate.getTime())
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24))
        
        return {
          id: sale.id,
          customerId: sale.customer_id,
          date: saleDate.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }),
          customerName: sale.customers?.contact_name || 'Unknown',
          mobile: sale.customers?.mobile || 'Unknown',
          deviceName: sale.device_name || 'Unknown',
          items: (sale.sale_items || []).map((item: any) => ({
            id: item.id,
            productId: item.product_id,
            productName: item.products?.name || 'Unknown',
            quantityBought: item.quantity,
            price: item.price,
            hasWarranty: item.has_warranty,
            daysSinceSale: diffDays,
            warrantyValid: item.has_warranty === true && diffDays <= 180
          }))
        }
      })
      setRetailSales(formattedRetailSales)

    } catch (err: any) {
      // error swallowed for production
      setError(err?.message || "Failed to load returns data")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // --- Utility ---
  const showSuccess = (msg: string) => {
    setSuccessMessage(msg)
    setTimeout(() => setSuccessMessage(null), 3000)
  }

  const deductStockSequentially = async (productId: string, quantityToDeduct: number) => {
    const product = masterInventory.find(p => p.id === productId)
    if (!product) throw new Error("Product not found in local state")

    let remainingDeduction = quantityToDeduct
    const activeBatches = product.batches.filter(b => b.status === 'Active (Selling First)' && b.quantity > 0)
    const queuedBatches = product.batches.filter(b => b.status === 'Queued' && b.quantity > 0)
    
    // Auto-promote Queued to Active if needed
    const allAvailableBatches = [...activeBatches, ...queuedBatches]
    
    const deductedBatches: { batchId: string, quantity: number }[] = []

    for (const batch of allAvailableBatches) {
      if (remainingDeduction <= 0) break

      const deductAmount = Math.min(batch.quantity, remainingDeduction)
      const newQty = batch.quantity - deductAmount
      
      const { error: bUpdateError } = await supabase
        .from('batches')
        .update({ 
          current_quantity: newQty, 
          status: newQty === 0 ? 'Depleted' : 'Active (Selling First)' 
        })
        .eq('id', batch.id)
      
      if (bUpdateError) throw bUpdateError
      
      deductedBatches.push({ batchId: batch.id, quantity: deductAmount })
      remainingDeduction -= deductAmount
    }

    if (remainingDeduction > 0) {
      throw new Error(`Insufficient stock. Need ${quantityToDeduct}, but only found ${quantityToDeduct - remainingDeduction}`)
    }
    
    return deductedBatches
  }

  // --- Tab 1: Handle Damage Submission ---
  const handleLogDamage = async () => {
    const qty = Number(damageQty)
    if (!damageProduct || qty <= 0 || !damageReason) {
      alert('Invalid input.')
      return
    }

    const prod = masterInventory.find(p => p.id === damageProduct)
    if (!prod || qty > prod.totalStock) {
      alert('Insufficient stock to deduct.')
      return
    }

    try {
      setIsProcessing(true)

      // 1. Deduct stock sequentially
      const deductedBatches = await deductStockSequentially(damageProduct, qty)
      const batchIds = deductedBatches.map(b => b.batchId)

      // 2. Insert into defective_items as 'Discarded (Wastage)'
      const { error: defError } = await supabase
        .from('defective_items')
        .insert({
          product_id: damageProduct,
          quantity: qty,
          reason: damageReason,
          resolution_status: 'Discarded (Wastage)'
        })
      
      if (defError) throw defError

      setDamageProduct('')
      setDamageQty('')
      setDamageReason('')
      showSuccess('Damage logged. Stock deducted and marked as wastage.')
      await fetchData()

    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to log damage")
    } finally {
      setIsProcessing(false)
    }
  }

  // Handle Tab 2 Search
  const searchResults = useMemo(() => {
    return customers.filter(c => 
      c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
      c.phone.includes(customerSearch)
    )
  }, [customers, customerSearch])

  // Memoize Bill List
  const renderedBills = useMemo(() => {
    if (!selectedCustomer) return null
    if (selectedCustomer.bills.length === 0) {
      return (
        <div className="text-center py-12 text-slate-400">
          <FileText className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p>No past invoices found.</p>
        </div>
      )
    }
    return (
      <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
        {selectedCustomer.bills.map(bill => (
          <div key={bill.id} className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <button 
              onClick={() => setExpandedBillId(expandedBillId === bill.id ? null : bill.id)}
              className="w-full flex items-center justify-between p-4 bg-white hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center space-x-4">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <p className="font-bold text-slate-900">INV-{bill.id.slice(0,6).toUpperCase()}</p>
                  <p className="text-xs text-slate-500">Date: {bill.date}</p>
                </div>
              </div>
              <div className="flex items-center space-x-4">
                <span className="font-bold text-slate-900">₹{bill.totalAmount.toLocaleString('en-IN')}</span>
                {expandedBillId === bill.id ? <ChevronDown className="w-5 h-5 text-slate-400" /> : <ChevronRight className="w-5 h-5 text-slate-400" />}
              </div>
            </button>

            {/* Bill Items Sub-view */}
            <AnimatePresence>
              {expandedBillId === bill.id && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                  style={{ willChange: 'opacity, height' }}
                  className="border-t border-slate-100 bg-slate-50/80 overflow-hidden"
                >
                  <div className="p-4 space-y-3">
                    {bill.items.map(item => (
                      <div key={item.id} className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200">
                        <div>
                          <p className="font-semibold text-slate-900 text-sm">{item.productName}</p>
                          <p className="text-xs text-slate-500">Bought: {item.quantityBought} units</p>
                        </div>
                        <div>
                          {item.warrantyValid ? (
                            <button 
                              onClick={() => handleClaimWarranty(item, bill.id)}
                              disabled={isProcessing}
                              className="px-4 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-bold transition-colors flex items-center shadow-sm disabled:opacity-50"
                            >
                              {isProcessing ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ShieldCheck className="w-4 h-4 mr-1.5" />} 
                              Claim Warranty
                            </button>
                          ) : (
                            <span className="px-3 py-1.5 bg-slate-100 text-slate-500 rounded-lg text-xs font-bold">Out of Warranty</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer, expandedBillId, isProcessing])

  // Memoize RMAs
  const renderedRmas = useMemo(() => {
    if (defectiveHolding.length === 0) {
      return (
        <tr>
          <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3 opacity-50" />
            <p className="text-lg font-medium text-slate-900">All caught up!</p>
            <p className="text-sm">No items currently waiting for RMA.</p>
          </td>
        </tr>
      )
    }
    
    return defectiveHolding.map(item => {
      const daysPending = Math.floor((new Date().getTime() - new Date(item.created_at).getTime()) / (1000 * 3600 * 24))
      return (
        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
          <td className="px-6 py-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                <Box className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <p className="font-bold text-slate-900">{item.products?.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">Qty: {item.quantity} • Reason: {item.reason}</p>
              </div>
            </div>
          </td>
          <td className="px-6 py-4">
            <div className="flex flex-col">
              <span className={`px-2 py-1 rounded w-fit text-[10px] uppercase tracking-wide font-bold mb-1 ${
                item.customer_id ? 'bg-blue-50 text-blue-700' : 'bg-orange-50 text-orange-700'
              }`}>
                {item.customer_id ? 'Customer Warranty' : 'Other'}
              </span>
              {item.customers && <span className="text-xs font-semibold text-slate-700">From: {item.customers.shop_name}</span>}
            </div>
          </td>
          <td className="px-6 py-4">
            <div className="flex items-center text-sm font-semibold text-slate-700">
              <span className={`w-2 h-2 rounded-full mr-2 ${daysPending > 30 ? 'bg-red-500' : 'bg-amber-400'}`}></span>
              {daysPending} Days
            </div>
          </td>
          <td className="px-6 py-4 text-right">
            <button 
              onClick={() => setResolvingItem(item)}
              className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors shadow-sm"
            >
              Resolve with Supplier
            </button>
          </td>
        </tr>
      )
    })
  }, [defectiveHolding])

  // --- Tab 2: Handle Warranty Claim ---
  const handleClaimWarranty = async (billItem: BillItem, billId: string) => {
    if (!selectedCustomer) return

    const targetProd = masterInventory.find(p => p.id === billItem.productId)
    if (!targetProd || targetProd.totalStock < 1) {
      alert('Insufficient fresh stock to provide a replacement!')
      return
    }

    try {
      setIsProcessing(true)

      // 1. Deduct 1 unit from fresh stock
      const deductedBatches = await deductStockSequentially(billItem.productId, 1)
      const deductedBatchId = deductedBatches.length > 0 ? deductedBatches[0].batchId : undefined

      // 2. Insert defective item as 'Pending Supplier RMA' linked to customer
      const { error: defError } = await supabase
        .from('defective_items')
        .insert({
          product_id: billItem.productId,
          customer_id: selectedCustomer.id,
          batch_id: deductedBatchId,
          quantity: 1,
          reason: `Warranty claim against bill ${billId.slice(0,8)}`,
          resolution_status: 'Pending Supplier RMA'
        })

      if (defError) throw defError

      showSuccess(`Warranty processed for ${selectedCustomer.name}!`)
      await fetchData()

    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to process warranty")
    } finally {
      setIsProcessing(false)
    }
  }

  // --- Tab 2.5: Handle Walk-in Warranty Claim ---
  const handleClaimWalkInWarranty = async (item: any, saleId: string, customerId: string) => {
    const targetProd = masterInventory.find(p => p.id === item.productId)
    if (!targetProd || targetProd.totalStock < 1) {
      alert('Insufficient fresh stock to provide a replacement!')
      return
    }

    try {
      setIsProcessing(true)

      // 1. Deduct 1 unit from fresh stock
      const deductedBatches = await deductStockSequentially(item.productId, 1)
      const deductedBatchId = deductedBatches.length > 0 ? deductedBatches[0].batchId : undefined

      // 2. Insert defective item as 'Pending Supplier RMA'
      const { error: defError } = await supabase
        .from('defective_items')
        .insert({
          product_id: item.productId,
          customer_id: customerId,
          batch_id: deductedBatchId,
          quantity: 1,
          reason: `Walk-in Retail warranty claim (Sale ID: ${saleId.slice(0,8)})`,
          resolution_status: 'Pending Supplier RMA'
        })

      if (defError) throw defError

      showSuccess(`Retail Warranty processed!`)
      await fetchData()

    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to process walk-in warranty")
    } finally {
      setIsProcessing(false)
    }
  }

  // --- Tab 3: Handle Resolution ---
  const executeResolution = async () => {
    if (!resolvingItem || !resolutionType) return

    try {
      setIsProcessing(true)

      if (resolutionType === 'SAME') {
        if (!resolvingItem.batch_id) {
          alert('Legacy RMA detected: Missing original Batch ID. The RMA is marked as resolved, but you MUST manually go to Master Inventory and add stock using the Batch Edit feature.')
          // We don't return here! We proceed to update the defective_item status below
        } else {
          // Fetch current batch
          const { data: currentBatch, error: cbError } = await supabase
            .from('batches')
            .select('current_quantity')
            .eq('id', resolvingItem.batch_id)
            .single()
            
          if (cbError) throw cbError

          // Increment stock in original batch
          const { error: batchError } = await supabase
            .from('batches')
            .update({ 
              current_quantity: Number(currentBatch.current_quantity) + Number(resolvingItem.quantity),
              status: 'Active (Selling First)'
            })
            .eq('id', resolvingItem.batch_id)

          if (batchError) throw batchError
        }
      }
      else if (resolutionType === 'DIFFERENT') {
        const qty = Number(newModelQty)
        if (!newModelName || qty <= 0) {
          alert('Please enter valid new model details.')
          return
        }

        // Create new product
        const { data: newProd, error: pError } = await supabase
          .from('products')
          .insert({
            name: newModelName,
            sku: `RMA-${Date.now().toString().slice(-6)}`,
            category: 'Replacement'
          })
          .select()
          .single()
        
        if (pError) throw pError

        // Create batch for new product
        const { error: bError } = await supabase
          .from('batches')
          .insert({
            product_id: newProd.id,
            bought_at: 0,
            selling_price: 0,
            initial_quantity: qty,
            current_quantity: qty,
            status: 'Active (Selling First)'
          })
        if (bError) throw bError
      }
      
      // Update the defective item status to 'Resolved'
      const { error: updateError } = await supabase
        .from('defective_items')
        .update({ resolution_status: 'Replaced from Stock' })
        .eq('id', resolvingItem.id)

      if (updateError) throw updateError

      showSuccess(`RMA Resolved successfully.`)
      
      setResolvingItem(null)
      setResolutionType(null)
      setNewModelName('')
      setNewModelQty('')
      await fetchData()

    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to resolve RMA")
    } finally {
      setIsProcessing(false)
    }
  }


  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F9FAFB]">
        <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
      </div>
    )
  }

  return (
    <div className="p-8 max-w-7xl mx-auto font-sans relative min-h-screen">
      
      {/* SUCCESS TOAST */}
      <AnimatePresence>
        {successMessage && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-8 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center space-x-3"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span className="font-medium text-sm">{successMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-6 py-4 rounded-2xl flex items-center shadow-sm">
          <AlertCircle className="w-5 h-5 mr-3 shrink-0" />
          <p className="font-medium text-sm">{error}</p>
        </div>
      )}

      {/* RESOLUTION MODAL (Tab 3) */}
      <AnimatePresence>
        {resolvingItem && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/30 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: -20 }}
              className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-lg text-slate-900">Resolve Supplier RMA</h3>
                <button onClick={() => { setResolvingItem(null); setResolutionType(null) }} className="text-slate-400 hover:text-slate-600 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6">
                <p className="text-sm font-medium text-amber-700 bg-amber-50 p-3 rounded-xl border border-amber-200 mb-6">
                  Resolving {resolvingItem.quantity}x {resolvingItem.products?.name}
                </p>

                <h4 className="text-sm font-semibold text-slate-700 mb-3">How did the supplier resolve this?</h4>
                
                <div className="grid grid-cols-3 gap-3 mb-6">
                  <button 
                    onClick={() => setResolutionType('SAME')}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center space-y-2 transition-all ${
                      resolutionType === 'SAME' ? 'bg-blue-50 border-blue-600 text-blue-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ArrowRightLeft className="w-5 h-5" />
                    <span className="text-xs font-semibold text-center">Gave Same Item</span>
                  </button>
                  <button 
                    onClick={() => setResolutionType('DIFFERENT')}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center space-y-2 transition-all ${
                      resolutionType === 'DIFFERENT' ? 'bg-purple-50 border-purple-600 text-purple-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <PackagePlus className="w-5 h-5" />
                    <span className="text-xs font-semibold text-center">Gave Different Model</span>
                  </button>
                  <button 
                    onClick={() => setResolutionType('CASH')}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center space-y-2 transition-all ${
                      resolutionType === 'CASH' ? 'bg-emerald-50 border-emerald-600 text-emerald-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Banknote className="w-5 h-5" />
                    <span className="text-xs font-semibold text-center">Cash Refund</span>
                  </button>
                </div>

                <AnimatePresence mode="wait">
                  {resolutionType === 'DIFFERENT' && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                      className="space-y-4 mb-6 overflow-hidden"
                    >
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">New Model Name</label>
                        <input 
                          type="text" value={newModelName} onChange={e => setNewModelName(e.target.value)}
                          placeholder="e.g., iPhone 14 Battery (Upgraded)"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Quantity Received</label>
                        <input 
                          type="number" min="1" value={newModelQty} onChange={e => setNewModelQty(e.target.value)}
                          placeholder="0"
                          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button 
                  onClick={executeResolution}
                  disabled={!resolutionType || isProcessing}
                  className={`w-full py-3.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center ${
                    !resolutionType || isProcessing ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Confirm Resolution'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HEADER */}
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Wholesale RMA & Warranty</h2>
        <p className="text-slate-500 mt-1">Manage B2B retailer warranties, in-store wastage, and supplier RMAs.</p>
      </div>

      {/* TABS */}
      <div className="flex space-x-2 mb-8 bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200 max-w-fit">
        <button
          onClick={() => setActiveTab('DAMAGE')}
          className={`flex items-center px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
            activeTab === 'DAMAGE' ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
          }`}
        >
          <AlertCircle className="w-4 h-4 mr-2" /> In-Store Damage
        </button>
        <button
          onClick={() => setActiveTab('WARRANTY')}
          className={`flex items-center px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
            activeTab === 'WARRANTY' ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
          }`}
        >
          <ShieldCheck className="w-4 h-4 mr-2" /> B2B Warranty Claims
        </button>
        <button
          onClick={() => setActiveTab('WALK_IN_WARRANTY')}
          className={`flex items-center px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
            activeTab === 'WALK_IN_WARRANTY' ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
          }`}
        >
          <User className="w-4 h-4 mr-2" /> Walk-in RMAs
        </button>
        <button
          onClick={() => setActiveTab('RMA')}
          className={`flex items-center px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
            activeTab === 'RMA' ? 'bg-white text-slate-900 shadow-sm border border-slate-200/60' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
          }`}
        >
          <RotateCcw className="w-4 h-4 mr-2" /> Supplier RMA Holding
          <span className="ml-2 bg-red-100 text-red-600 px-2 py-0.5 rounded-full text-[10px]">{defectiveHolding.length}</span>
        </button>
      </div>

      {/* TAB CONTENT (ANIMATED) */}
      <AnimatePresence mode="wait">
        
        {/* TAB 1: IN-STORE DAMAGE (Cascading) */}
        {activeTab === 'DAMAGE' && (
          <motion.div 
            key="damage"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            style={{ willChange: 'transform, opacity' }}
            className="bg-white border border-slate-200 rounded-3xl p-8 max-w-2xl shadow-sm"
          >
            <div className="mb-6">
              <h3 className="text-xl font-bold text-slate-900">Log In-Store Damage</h3>
              <p className="text-sm text-slate-500 mt-1">Deducts from Master Inventory and marks as Discarded (Wastage).</p>
            </div>

            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Select Category</label>
                <select 
                  value={damageCategory} onChange={(e) => {setDamageCategory(e.target.value); setDamageProduct('')}}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                >
                  <option value="">-- Choose Category --</option>
                  {Array.from(new Set(masterInventory.map(p => p.category))).filter(Boolean).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <AnimatePresence>
                {damageCategory && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} style={{ willChange: 'opacity, height' }}>
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5 mt-5">Select Product</label>
                    <select 
                      value={damageProduct} onChange={(e) => setDamageProduct(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                    >
                      <option value="">-- Choose Product --</option>
                      {masterInventory.filter(p => p.category === damageCategory && p.totalStock > 0).map(p => (
                        <option key={p.id} value={p.id}>{p.name} (Stock: {p.totalStock})</option>
                      ))}
                    </select>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="pt-2">
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Quantity Damaged</label>
                <input 
                  type="number" min="1" value={damageQty} onChange={e => setDamageQty(e.target.value)}
                  placeholder="e.g. 1"
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Reason / Details</label>
                <textarea 
                  rows={3} value={damageReason} onChange={e => setDamageReason(e.target.value)}
                  placeholder="e.g. Screen cracked during unboxing..."
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium resize-none"
                />
              </div>

              <button 
                onClick={handleLogDamage}
                disabled={!damageProduct || !damageQty || !damageReason || isProcessing}
                className={`w-full py-3.5 rounded-xl text-sm font-bold transition-all shadow-md flex items-center justify-center ${
                  !damageProduct || !damageQty || !damageReason || isProcessing ? 'bg-slate-100 text-slate-400 shadow-none cursor-not-allowed' : 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20'
                }`}
              >
                {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Log Damage & Discard'}
              </button>
            </div>
          </motion.div>
        )}

        {/* TAB 2: B2B WARRANTY CLAIMS */}
        {activeTab === 'WARRANTY' && (
          <motion.div 
            key="warranty"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            style={{ willChange: 'transform, opacity' }}
            className="flex flex-col md:flex-row gap-8 max-w-6xl"
          >
            {/* Left side: Search Customer */}
            <div className="w-full md:w-1/3 space-y-4">
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 mb-4">Select Retailer</h3>
                <div className="relative mb-6">
                  <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                  <input 
                    type="text" value={customerSearch} onChange={e => {setCustomerSearch(e.target.value); setSelectedCustomer(null); setExpandedBillId(null);}}
                    placeholder="Search retailer name..."
                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                  />
                </div>
                
                {/* Search Results */}
                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                  {customerSearch.trim().length > 0 && searchResults.map(customer => (
                    <button
                      key={customer.id}
                      onClick={() => setSelectedCustomer(customer)}
                      className={`w-full text-left p-4 rounded-xl border transition-all ${
                        selectedCustomer?.id === customer.id ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-white border-slate-100 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          selectedCustomer?.id === customer.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                        }`}>
                          <User className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 text-sm">{customer.name}</p>
                          <p className="text-xs text-slate-500">{customer.phone}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                  {customerSearch.trim().length > 0 && searchResults.length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">No retailers found.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Right side: Ledger / Bills */}
            <div className="w-full md:w-2/3">
              <AnimatePresence mode="wait">
                {selectedCustomer ? (
                  <motion.div 
                    key={selectedCustomer.id}
                    initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                    style={{ willChange: 'transform, opacity' }}
                    className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden"
                  >
                    <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                      <div>
                        <h3 className="text-xl font-bold text-slate-900">{selectedCustomer.name}&apos;s Purchase History</h3>
                        <p className="text-sm text-slate-500 mt-1">Claim warranty on past items.</p>
                      </div>
                    </div>

                    <div className="p-6">
                      {renderedBills}
                    </div>
                  </motion.div>
                ) : (
                  <div className="h-full min-h-[300px] border-2 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center text-slate-400">
                    <User className="w-16 h-16 opacity-20 mb-4" />
                    <p className="text-lg font-medium text-slate-600">Select a retailer</p>
                    <p className="text-sm">Search and select a retailer to view history.</p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}

        {/* TAB 2.5: WALK-IN WARRANTY CLAIMS */}
        {activeTab === 'WALK_IN_WARRANTY' && (
          <motion.div 
            key="walkin-warranty"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            style={{ willChange: 'transform, opacity' }}
            className="flex flex-col md:flex-row gap-8 max-w-6xl"
          >
            {/* Walk-in Search & List */}
            <div className="w-full space-y-4">
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                <h3 className="text-lg font-bold text-slate-900 mb-4">Walk-in Retail Sales</h3>
                <div className="relative mb-6">
                  <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                  <input 
                    type="text" value={walkInSearch} onChange={e => setWalkInSearch(e.target.value)}
                    placeholder="Search by customer name, mobile, or device..."
                    className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                  />
                </div>
                
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                  {retailSales
                    .filter(s => 
                      s.customerName.toLowerCase().includes(walkInSearch.toLowerCase()) || 
                      s.mobile.includes(walkInSearch) || 
                      s.deviceName.toLowerCase().includes(walkInSearch.toLowerCase())
                    )
                    .map(sale => (
                    <div key={sale.id} className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm bg-white">
                      <div className="p-4 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                          <p className="font-bold text-slate-900">{sale.customerName} - {sale.mobile}</p>
                          <p className="text-xs text-slate-500 mt-1">Device: {sale.deviceName} • Date: {sale.date}</p>
                        </div>
                      </div>
                      <div className="p-4 space-y-3 border-t border-slate-100">
                        {sale.items.map(item => (
                          <div key={item.id} className="flex flex-col md:flex-row md:items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-100 gap-4">
                            <div>
                              <p className="font-semibold text-slate-900 text-sm">{item.productName}</p>
                              <p className="text-xs text-slate-500 mt-0.5">Bought: {item.quantityBought} unit(s) • ₹{item.price}</p>
                            </div>
                            <div>
                              {item.warrantyValid ? (
                                <button 
                                  onClick={() => handleClaimWalkInWarranty(item, sale.id, sale.customerId)}
                                  disabled={isProcessing}
                                  className="px-4 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-bold transition-colors flex items-center shadow-sm disabled:opacity-50"
                                >
                                  {isProcessing ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ShieldCheck className="w-4 h-4 mr-1.5" />} 
                                  Claim 180-Day Warranty
                                </button>
                              ) : (
                                <span className="px-3 py-1.5 bg-slate-100 text-slate-500 rounded-lg text-xs font-bold inline-flex items-center">
                                  {item.hasWarranty ? 'Warranty Expired' : 'No Warranty'}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {retailSales.length > 0 && walkInSearch && retailSales.filter(s => s.customerName.toLowerCase().includes(walkInSearch.toLowerCase()) || s.mobile.includes(walkInSearch) || s.deviceName.toLowerCase().includes(walkInSearch.toLowerCase())).length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">No retail sales match your search.</p>
                  )}
                  {retailSales.length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">No walk-in retail sales found.</p>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 3: DEFECTIVE HOLDING (RMA) */}
        {activeTab === 'RMA' && (
          <motion.div 
            key="rma"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            style={{ willChange: 'transform, opacity' }}
            className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Supplier RMA Zone</h3>
                <p className="text-sm text-slate-500 mt-1">Items waiting to be returned to the supplier.</p>
              </div>
              <div className="bg-red-50 text-red-600 px-3 py-1.5 rounded-lg text-sm font-bold flex items-center">
                <AlertCircle className="w-4 h-4 mr-2" /> {defectiveHolding.length} Pending RMAs
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-h-[200px]">
                <thead>
                  <tr className="bg-white border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                    <th className="px-6 py-4">Product Details</th>
                    <th className="px-6 py-4">Source</th>
                    <th className="px-6 py-4">Days Pending</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {renderedRmas}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  )
}
