'use client'

import { useState, useMemo, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, ShoppingCart, CheckCircle2, UserPlus, Smartphone, Banknote, ShieldCheck, Battery, MonitorSmartphone, Loader2, X } from 'lucide-react'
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
  category: string
  sku: string
  activeBatches: Batch[]
}

type CartItem = {
  id: string // product.id + batch.id
  product: Product
  batch: Batch
  quantity: number
}

export default function WalkInPOS() {
  // State
  const [products, setProducts] = useState<Product[]>([])
  const [isLoadingData, setIsLoadingData] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const [activeCategory, setActiveCategory] = useState<'Battery' | 'Display/Glass'>('Battery')
  const [searchQuery, setSearchQuery] = useState('')
  
  const [customerName, setCustomerName] = useState('')
  const [mobile, setMobile] = useState('')
  const [deviceName, setDeviceName] = useState('')
  const [hasWarranty, setHasWarranty] = useState(true)
  
  const [cart, setCart] = useState<CartItem[]>([])
  const [isProcessing, setIsProcessing] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Fetch Data
  const fetchProducts = async () => {
    try {
      setIsLoadingData(true)
      const { data, error } = await supabase
        .from('products')
        .select(`
          id, name, category, sku,
          batches (
            id, bought_at, selling_price, current_quantity, status
          )
        `)
        .in('category', ['Battery', 'Display/Glass'])
        .order('name')

      if (error) throw error

      const formattedProducts: Product[] = (data || []).map((p: any) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        sku: p.sku,
        activeBatches: (p.batches || [])
          .filter((b: any) => b.current_quantity > 0)
          .map((b: any) => ({
            id: b.id,
            boughtAt: Number(b.bought_at),
            sellingAt: Number(b.selling_price),
            quantity: b.current_quantity,
            status: b.status
          }))
          .sort((a: Batch, b: Batch) => {
            if (a.status === 'Active (Selling First)' && b.status !== 'Active (Selling First)') return -1
            if (b.status === 'Active (Selling First)' && a.status !== 'Active (Selling First)') return 1
            return 0
          })
      }))

      setProducts(formattedProducts)
    } catch (err: any) {
      // error swallowed for production
      setError(err?.message || "Failed to load products")
    } finally {
      setIsLoadingData(false)
    }
  }

  useEffect(() => {
    fetchProducts()
  }, [])

  // Auto-manage warranty checkbox visibility/state
  useEffect(() => {
    if (activeCategory === 'Display/Glass') {
      setHasWarranty(false)
    } else if (activeCategory === 'Battery') {
      setHasWarranty(true)
    }
  }, [activeCategory])

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          p.sku.toLowerCase().includes(searchQuery.toLowerCase())
      const matchCat = p.category === activeCategory
      return matchSearch && matchCat
    })
  }, [products, searchQuery, activeCategory])

  const handleAddToCart = (product: Product, batch: Batch) => {
    if (cart.length >= 1) {
      alert("Retail walk-in sales are limited to 1 item per bill to cleanly track the device and warranty.")
      return
    }

    setCart([{
      id: `${product.id}_${batch.id}`,
      product,
      batch,
      quantity: 1
    }])
  }

  const handleCheckout = async () => {
    if (cart.length === 0) return
    if (!customerName || !mobile || !deviceName) {
      alert("Please fill in Customer Name, Mobile, and Device Name.")
      return
    }

    try {
      setIsProcessing(true)

      // 1. Insert Customer
      const { data: customerData, error: customerError } = await supabase
        .from('customers')
        .insert({
          contact_name: customerName,
          shop_name: 'Retail Walk-in',
          mobile: mobile,
          address: 'Walk-in Customer'
        })
        .select()
        .single()

      if (customerError) throw customerError
      const customerId = customerData.id

      // 2. Insert Sale
      const cartItem = cart[0]
      const { data: saleData, error: saleError } = await supabase
        .from('sales')
        .insert({
          customer_id: customerId,
          total_amount: cartItem.batch.sellingAt,
          sale_type: 'retail',
          device_name: deviceName
        })
        .select()
        .single()

      if (saleError) throw saleError
      const saleId = saleData.id

      // 3. Insert Sale Item
      const { error: itemError } = await supabase
        .from('sale_items')
        .insert({
          sale_id: saleId,
          batch_id: cartItem.batch.id,
          product_id: cartItem.product.id,
          quantity: 1,
          price: cartItem.batch.sellingAt,
          has_warranty: hasWarranty
        })

      if (itemError) throw itemError

      // 4. Deduct Stock
      const { data: currentBatch, error: bFetchError } = await supabase
        .from('batches')
        .select('current_quantity, status')
        .eq('id', cartItem.batch.id)
        .single()

      if (bFetchError) throw bFetchError

      const newQty = Math.max(0, currentBatch.current_quantity - 1)
      const { error: bUpdateError } = await supabase
        .from('batches')
        .update({ 
          current_quantity: newQty,
          status: newQty === 0 ? 'Depleted' : currentBatch.status
        })
        .eq('id', cartItem.batch.id)

      if (bUpdateError) throw bUpdateError

      // Success
      setSuccessMsg(`Retail Sale completed for ${customerName} (${deviceName})`)
      setTimeout(() => setSuccessMsg(null), 3000)
      
      // Reset Form
      setCart([])
      setCustomerName('')
      setMobile('')
      setDeviceName('')
      fetchProducts()
      
    } catch (err: any) {
      alert(err?.message || "Failed to process retail sale")
    } finally {
      setIsProcessing(false)
    }
  }

  if (isLoadingData) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-8">
        <div className="bg-red-50 text-red-600 p-4 rounded-xl font-medium">{error}</div>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-auto bg-slate-50 relative">
      <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Retail POS</h1>
            <p className="text-slate-500 mt-1">Walk-in repairs and direct sales.</p>
          </div>
        </div>

        {successMsg && (
          <div className="bg-emerald-50 text-emerald-700 p-4 rounded-2xl flex items-center font-medium border border-emerald-100">
            <CheckCircle2 className="w-5 h-5 mr-3 flex-shrink-0" />
            {successMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Product Selection */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Category Toggles */}
            <div className="flex p-1 bg-white border border-slate-200 rounded-2xl shadow-sm">
              <button
                onClick={() => setActiveCategory('Battery')}
                className={`flex-1 flex items-center justify-center py-3 px-4 rounded-xl font-semibold transition-all ${
                  activeCategory === 'Battery'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Battery className="w-5 h-5 mr-2" />
                Batteries
              </button>
              <button
                onClick={() => setActiveCategory('Display/Glass')}
                className={`flex-1 flex items-center justify-center py-3 px-4 rounded-xl font-semibold transition-all ${
                  activeCategory === 'Display/Glass'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <MonitorSmartphone className="w-5 h-5 mr-2" />
                Displays & Glass
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input 
                type="text" 
                placeholder={`Search ${activeCategory}...`}
                className="w-full pl-11 pr-4 py-4 bg-white border border-slate-200 rounded-2xl focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 shadow-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Product List */}
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
              <div className="max-h-[500px] overflow-y-auto p-2">
                {filteredProducts.length === 0 ? (
                  <div className="p-12 text-center text-slate-500">
                    <Search className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p className="text-lg font-medium">No products found</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {filteredProducts.map(product => {
                      const totalQty = product.activeBatches.reduce((acc, b) => acc + b.quantity, 0)
                      const isOutOfStock = totalQty === 0
                      
                      return (
                        <div key={product.id} className={`p-4 border rounded-2xl transition-all ${isOutOfStock ? 'opacity-50 bg-slate-50 border-slate-200' : 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-md'}`}>
                          <div className="flex justify-between items-start">
                            <div>
                              <h3 className="font-bold text-slate-900">{product.name}</h3>
                              <p className="text-xs text-slate-500 font-mono mt-1">{product.sku}</p>
                            </div>
                            {isOutOfStock ? (
                              <span className="px-2 py-1 bg-slate-100 text-slate-600 text-xs font-semibold rounded-lg">Out of stock</span>
                            ) : (
                              <span className="px-2 py-1 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-lg">{totalQty} in stock</span>
                            )}
                          </div>
                          
                          {!isOutOfStock && product.activeBatches.length > 0 && (
                            <div className="mt-4 space-y-2">
                              {product.activeBatches.map(batch => (
                                <div key={batch.id} className="flex items-center justify-between bg-slate-50 p-2 rounded-xl">
                                  <div>
                                    <p className="text-sm font-semibold text-slate-900">₹{batch.sellingAt}</p>
                                    <p className="text-xs text-slate-500">{batch.quantity} available</p>
                                  </div>
                                  <button
                                    onClick={() => handleAddToCart(product, batch)}
                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors shadow-sm"
                                  >
                                    Select
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Checkout Form */}
          <div className="lg:col-span-4">
            <div className="bg-white border border-slate-200 rounded-3xl shadow-sm sticky top-8 overflow-hidden">
              <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                <h2 className="text-lg font-bold text-slate-900 flex items-center">
                  <UserPlus className="w-5 h-5 mr-2 text-blue-600" />
                  Customer Details
                </h2>
              </div>
              
              <div className="p-6 space-y-5">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-700">Customer Name <span className="text-red-500">*</span></label>
                  <input 
                    type="text" 
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900"
                  />
                </div>
                
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-700">Mobile Number <span className="text-red-500">*</span></label>
                  <input 
                    type="tel" 
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit number"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-700">Device Name <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      type="text" 
                      value={deviceName}
                      onChange={(e) => setDeviceName(e.target.value)}
                      placeholder="e.g. Vivo V27"
                      className="w-full pl-9 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900"
                    />
                  </div>
                </div>

                {activeCategory === 'Battery' && (
                  <div className="pt-2">
                    <label className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-100 rounded-xl cursor-pointer hover:bg-blue-100/50 transition-colors">
                      <div className="relative flex items-center justify-center mt-0.5">
                        <input 
                          type="checkbox" 
                          checked={hasWarranty}
                          onChange={(e) => setHasWarranty(e.target.checked)}
                          className="w-5 h-5 peer appearance-none border-2 border-blue-400 rounded bg-white checked:bg-blue-600 checked:border-blue-600 transition-colors"
                        />
                        <ShieldCheck className="w-3.5 h-3.5 text-white absolute pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" />
                      </div>
                      <div>
                        <p className="font-semibold text-blue-900 text-sm">Include 6-Month Warranty</p>
                        <p className="text-xs text-blue-700 mt-0.5">Recommended for all battery replacements.</p>
                      </div>
                    </label>
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-slate-100 bg-slate-50/80">
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Selected Item</h3>
                
                <AnimatePresence mode="popLayout">
                  {cart.length > 0 ? (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm flex items-center justify-between mb-6"
                    >
                      <div>
                        <p className="font-bold text-slate-900">{cart[0].product.name}</p>
                        <p className="text-sm font-medium text-slate-500">₹{cart[0].batch.sellingAt}</p>
                      </div>
                      <button 
                        onClick={() => setCart([])}
                        className="w-8 h-8 flex items-center justify-center bg-slate-100 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-lg transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </motion.div>
                  ) : (
                    <div className="border-2 border-dashed border-slate-200 p-6 rounded-xl flex flex-col items-center justify-center text-slate-400 mb-6">
                      <ShoppingCart className="w-6 h-6 mb-2 opacity-50" />
                      <p className="text-sm font-medium">No item selected</p>
                    </div>
                  )}
                </AnimatePresence>

                <div className="flex items-center justify-between mb-6">
                  <span className="text-slate-500 font-medium">Total Amount</span>
                  <span className="text-2xl font-bold text-slate-900 tabular-nums">
                    ₹{cart.length > 0 ? cart[0].batch.sellingAt : '0'}
                  </span>
                </div>

                <button 
                  onClick={handleCheckout}
                  disabled={isProcessing || cart.length === 0}
                  className="w-full py-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:hover:bg-slate-900 text-white font-bold rounded-xl transition-all flex items-center justify-center shadow-md hover:shadow-lg"
                >
                  {isProcessing ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Banknote className="w-5 h-5 mr-2" />
                      Complete Retail Sale
                    </>
                  )}
                </button>
              </div>

            </div>
          </div>

        </div>
      </div>
    </div>
  )
}
