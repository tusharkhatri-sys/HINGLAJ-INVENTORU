'use client'

import { useState, useMemo, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, ShoppingCart, Plus, Minus, X, CreditCard, Banknote, Smartphone, CheckCircle2, RotateCcw, Box, User, Building2, Loader2 } from 'lucide-react'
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
}

type CartItem = {
  id: string // Unique ID for cart row (usually productId_batchId)
  product: Product
  batch: Batch
  quantity: number
}

// B2B Customers
type Customer = {
  id: string
  contactName: string
  shopName: string
  mobile: string
  address: string
}

export default function POSPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [isLoadingData, setIsLoadingData] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Product Search
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  
  // Customer Search
  const [customerSearch, setCustomerSearch] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false)

  // Billing
  const [discount, setDiscount] = useState<string>('')
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI' | 'Card'>('Cash')
  const [isSuccess, setIsSuccess] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [swappingItemId, setSwappingItemId] = useState<string | null>(null)

  // --- Fetch Data ---
  const fetchPOSData = async () => {
    try {
      setIsLoadingData(true)
      
      const [custRes, prodRes] = await Promise.all([
        supabase.from('customers').select('*').neq('shop_name', 'Retail Walk-in').order('created_at', { ascending: false }),
        supabase.from('products').select(`
          id, name, sku, category,
          batches (id, bought_at, selling_price, initial_quantity, current_quantity, status)
        `).order('name')
      ])

      if (custRes.error) throw custRes.error
      if (prodRes.error) throw prodRes.error

      setCustomers((custRes.data || []).map((c: any) => ({
        id: c.id,
        contactName: c.contact_name,
        shopName: c.shop_name,
        mobile: c.mobile,
        address: c.address || ''
      })))

      setProducts((prodRes.data || []).map((p: any) => ({
        id: p.id,
        name: p.name,
        sku: p.sku || '',
        category: p.category || '',
        batches: (p.batches || []).map((b: any) => ({
          id: b.id,
          boughtAt: b.bought_at,
          sellingAt: b.selling_price,
          quantity: b.current_quantity,
          status: b.status
        }))
      })))
      
    } catch (err: any) {
      // error swallowed for production
      setError(err?.message || "Failed to load POS data")
    } finally {
      setIsLoadingData(false)
    }
  }

  useEffect(() => {
    fetchPOSData()
  }, [])

  // --- Customer Search Logic ---
  const filteredCustomers = customers.filter(c => 
    c.shopName.toLowerCase().includes(customerSearch.toLowerCase()) || 
    c.contactName.toLowerCase().includes(customerSearch.toLowerCase()) || 
    c.mobile.includes(customerSearch)
  )

  // --- Auto-FIFO Cart Logic ---
  const handleQuickAdd = (product: Product) => {
    const currentAllocations = cart.filter(c => c.product.id === product.id)
    
    let targetBatch: Batch | null = null
    
    for (const batch of product.batches) {
      if (batch.quantity === 0 || batch.status === 'Depleted') continue
      
      const allocatedQty = currentAllocations.find(c => c.batch.id === batch.id)?.quantity || 0
      if (allocatedQty < batch.quantity) {
        targetBatch = batch
        break
      }
    }

    if (!targetBatch) {
      alert('Out of stock for this product!')
      return
    }

    const cartItemId = `${product.id}_${targetBatch.id}`
    setCart(prev => {
      const existing = prev.find(c => c.id === cartItemId)
      if (existing) {
        return prev.map(c => c.id === cartItemId ? { ...c, quantity: c.quantity + 1 } : c)
      }
      return [...prev, { id: cartItemId, product, batch: targetBatch!, quantity: 1 }]
    })
  }

  const handleIncrement = (cartItem: CartItem) => {
    if (cartItem.quantity < cartItem.batch.quantity) {
      setCart(prev => prev.map(c => c.id === cartItem.id ? { ...c, quantity: c.quantity + 1 } : c))
    } else {
      handleQuickAdd(cartItem.product)
    }
  }

  const handleDecrement = (cartItem: CartItem) => {
    if (cartItem.quantity > 1) {
      setCart(prev => prev.map(c => c.id === cartItem.id ? { ...c, quantity: c.quantity - 1 } : c))
    } else {
      setCart(prev => prev.filter(c => c.id !== cartItem.id))
    }
  }

  const handleRemove = (cartItemId: string) => {
    setCart(prev => prev.filter(c => c.id !== cartItemId))
  }

  const handleSwapBatch = (cartItem: CartItem, newBatch: Batch) => {
    const newQty = Math.min(cartItem.quantity, newBatch.quantity)
    const newCartItemId = `${cartItem.product.id}_${newBatch.id}`
    
    setCart(prev => {
      const filtered = prev.filter(c => c.id !== cartItem.id)
      const existing = filtered.find(c => c.id === newCartItemId)
      
      if (existing) {
        return filtered.map(c => c.id === newCartItemId ? { ...c, quantity: c.quantity + newQty } : c)
      }
      return [...filtered, { id: newCartItemId, product: cartItem.product, batch: newBatch, quantity: newQty }]
    })
    setSwappingItemId(null)
  }

  // --- Billing Calculations ---
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.batch.sellingAt * item.quantity), 0)
  }, [cart])

  const discountAmount = Number(discount) || 0
  const grandTotal = Math.max(0, subtotal - discountAmount)

  const handleCheckout = async () => {
    if (cart.length === 0) return
    if (!selectedCustomer) {
      alert("A Retailer must be selected to process this wholesale order.")
      return
    }
    
    try {
      setIsProcessing(true)

      // 1. Insert Sale
      const { data: saleData, error: saleError } = await supabase
        .from('sales')
        .insert({
          customer_id: selectedCustomer.id,
          total_amount: grandTotal,
          discount_amount: discountAmount,
          payment_method: paymentMethod
        })
        .select()
        .single()

      if (saleError) throw saleError

      const saleId = saleData.id

      // 2. Insert Sale Items
      const saleItemsToInsert = cart.map(item => ({
        sale_id: saleId,
        batch_id: item.batch.id,
        product_id: item.product.id,
        quantity: item.quantity,
        price: item.batch.sellingAt,
        has_warranty: item.product.category === 'Battery'
      }))

      const { error: itemsError } = await supabase
        .from('sale_items')
        .insert(saleItemsToInsert)

      if (itemsError) throw itemsError

      // 3. Deduct Batches sequentially (MVP)
      for (const item of cart) {
        const { data: currentBatch, error: bFetchError } = await supabase
          .from('batches')
          .select('current_quantity, status')
          .eq('id', item.batch.id)
          .single()

        if (bFetchError) throw bFetchError

        const newQty = Math.max(0, currentBatch.current_quantity - item.quantity)
        
        const { error: bUpdateError } = await supabase
          .from('batches')
          .update({ 
            current_quantity: newQty,
            status: newQty === 0 ? 'Depleted' : currentBatch.status
          })
          .eq('id', item.batch.id)

        if (bUpdateError) throw bUpdateError
      }

      setIsSuccess(true)
      setTimeout(() => {
        setIsSuccess(false)
        setCart([])
        setDiscount('')
        setPaymentMethod('Cash')
        setSelectedCustomer(null)
        setCustomerSearch('')
      }, 2500)
      
      // refresh products for updated batches
      fetchPOSData()

    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to process sale")
    } finally {
      setIsProcessing(false)
    }
  }

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(search.toLowerCase()) || 
    p.sku.toLowerCase().includes(search.toLowerCase())
  )

  if (isLoadingData) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F9FAFB]">
        <Loader2 className="w-10 h-10 animate-spin text-blue-500" />
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-[#F9FAFB] overflow-hidden font-sans">
      
      {/* SUCCESS TOAST OVERLAY */}
      <AnimatePresence>
        {isSuccess && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-white/80 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.8, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.8, y: -20 }}
              className="bg-white p-10 rounded-3xl shadow-2xl flex flex-col items-center border border-emerald-100"
            >
              <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center mb-6">
                <CheckCircle2 className="w-10 h-10 text-emerald-500" />
              </div>
              <h2 className="text-3xl font-bold text-slate-900 mb-2">Sale Complete!</h2>
              <p className="text-slate-500 text-lg">Invoice generated for {selectedCustomer?.shopName}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LEFT SIDE: Products & Search (60%) */}
      <div className="w-[60%] flex flex-col h-full border-r border-slate-200 bg-[#F9FAFB]">
        {/* Top Search Bar */}
        <div className="p-6 bg-white border-b border-slate-100">
          <div className="relative">
            <Search className="absolute left-4 top-4 w-6 h-6 text-slate-400" />
            <input 
              autoFocus
              type="text" 
              placeholder="Scan barcode or search products..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-lg focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all text-slate-900 placeholder:text-slate-400"
            />
          </div>
        </div>

        {/* Quick Add Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Quick Add Items</h3>
          
          {error && (
            <div className="mb-4 bg-red-50 text-red-600 px-4 py-3 rounded-xl text-sm border border-red-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProducts.map(product => {
              const totalStock = product.batches.reduce((sum, b) => b.status !== 'Depleted' ? sum + b.quantity : sum, 0)
              
              return (
                <motion.button
                  key={product.id}
                  whileHover={{ y: -2, boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05)' }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleQuickAdd(product)}
                  disabled={totalStock === 0}
                  className={`relative p-5 rounded-2xl text-left transition-all border ${
                    totalStock === 0 
                      ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed' 
                      : 'bg-white border-slate-200 hover:border-blue-300 shadow-sm'
                  }`}
                >
                  <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center mb-3">
                    <Box className="w-5 h-5 text-slate-600" />
                  </div>
                  <h4 className="font-bold text-slate-900 leading-tight mb-1">{product.name}</h4>
                  <p className="text-xs text-slate-500 mb-3">{product.sku}</p>
                  <div className="flex items-center justify-between mt-auto">
                    <span className="font-semibold text-blue-600">
                      {`₹${product.batches.find(b => b.status !== 'Depleted' && b.quantity > 0)?.sellingAt || '-'}`}
                    </span>
                    <span className={`text-xs font-medium px-2 py-1 rounded-md ${totalStock > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                      {totalStock} in stock
                    </span>
                  </div>
                </motion.button>
              )
            })}
            
            {filteredProducts.length === 0 && (
              <div className="col-span-full py-12 text-center text-slate-400">
                <Search className="w-8 h-8 mx-auto mb-3 opacity-20" />
                No products found
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT SIDE: Cart & Billing (40%) */}
      <div className="w-[40%] bg-white flex flex-col h-full shadow-[-10px_0_30px_rgba(0,0,0,0.02)] z-10 relative">
        
        {/* CUSTOMER SELECTION HUB */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/50">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center">
            <Building2 className="w-4 h-4 mr-1.5" /> Customer Details
          </h3>
          
          <AnimatePresence mode="wait">
            {selectedCustomer ? (
              <motion.div 
                key="selected"
                initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white border border-blue-200 shadow-sm shadow-blue-600/5 rounded-xl p-3 flex justify-between items-center"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{selectedCustomer.shopName}</h4>
                    <p className="text-xs text-slate-500">{selectedCustomer.mobile}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedCustomer(null)}
                  className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-50 hover:bg-slate-100 text-slate-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            ) : (
              <motion.div key="search" className="relative z-20">
                <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                <input 
                  type="text" 
                  value={customerSearch}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value)
                    setIsCustomerDropdownOpen(true)
                  }}
                  onFocus={() => setIsCustomerDropdownOpen(true)}
                  placeholder="Search Retailer (Required)..."
                  className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all placeholder:text-slate-400"
                />
                
                {/* Search Dropdown */}
                <AnimatePresence>
                  {isCustomerDropdownOpen && customerSearch.length > 0 && (
                    <motion.div 
                      initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
                      className="absolute top-full left-0 w-full mt-1 bg-white border border-slate-200 shadow-xl rounded-xl overflow-hidden"
                    >
                      {filteredCustomers.length > 0 ? (
                        <div className="max-h-48 overflow-y-auto">
                          {filteredCustomers.map(customer => (
                            <button
                              key={customer.id}
                              onClick={() => {
                                setSelectedCustomer(customer)
                                setCustomerSearch('')
                                setIsCustomerDropdownOpen(false)
                              }}
                              className="w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-slate-50 transition-colors"
                            >
                              <div className="font-semibold text-slate-900 text-sm">{customer.shopName}</div>
                              <div className="text-xs text-slate-500">{customer.contactName} • {customer.mobile}</div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="px-4 py-3 text-sm text-slate-500 text-center">No retailers found.</div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Cart Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white">
          <h2 className="text-lg font-bold text-slate-900 flex items-center">
            <ShoppingCart className="w-5 h-5 mr-2 text-slate-800" />
            Current Bill
          </h2>
          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full text-xs font-semibold">
            {cart.length} Items
          </span>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-50/50">
          <AnimatePresence mode="popLayout">
            {cart.length === 0 && (
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="h-full flex flex-col items-center justify-center text-slate-400 space-y-3"
              >
                <ShoppingCart className="w-12 h-12 opacity-20" />
                <p className="text-sm font-medium">Cart is empty</p>
              </motion.div>
            )}

            {cart.map((item) => (
              <motion.div
                layout
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
                key={item.id}
                className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200 mb-3 relative"
              >
                <div className="flex justify-between items-start mb-2">
                  <div className="pr-6">
                    <h4 className="font-bold text-slate-900 text-sm">{item.product.name}</h4>
                    <div className="flex items-center mt-1 space-x-2">
                      <span className="text-[10px] text-slate-500 font-medium bg-slate-100 px-1.5 py-0.5 rounded">
                        Batch: {item.batch.status} (₹{item.batch.sellingAt})
                      </span>
                      
                      <div className="relative">
                        <button 
                          onClick={() => setSwappingItemId(swappingItemId === item.id ? null : item.id)}
                          className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold flex items-center bg-blue-50 px-1.5 py-0.5 rounded transition-colors"
                        >
                          <RotateCcw className="w-3 h-3 mr-1" /> Swap
                        </button>

                        <AnimatePresence>
                          {swappingItemId === item.id && (
                            <motion.div 
                              initial={{ opacity: 0, y: 5, scale: 0.95 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 5, scale: 0.95 }}
                              className="absolute top-full left-0 mt-1 w-48 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden"
                            >
                              <div className="px-2 py-1.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-600">
                                Available Batches
                              </div>
                              <div className="max-h-32 overflow-y-auto p-1">
                                {item.product.batches.filter(b => b.quantity > 0).map(b => (
                                  <button
                                    key={b.id}
                                    onClick={() => handleSwapBatch(item, b)}
                                    className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition-colors ${
                                      b.id === item.batch.id ? 'bg-blue-50 text-blue-700 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                                    }`}
                                  >
                                    <div className="flex justify-between">
                                      <span>₹{b.sellingAt}</span>
                                      <span className="text-slate-400">Qty: {b.quantity}</span>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                    </div>
                  </div>
                  <button 
                    onClick={() => handleRemove(item.id)}
                    className="absolute top-3 right-3 text-slate-300 hover:text-red-500 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center bg-slate-50 rounded-xl border border-slate-200 p-0.5">
                    <button 
                      onClick={() => handleDecrement(item)}
                      className="w-6 h-6 flex items-center justify-center bg-white rounded-lg shadow-sm border border-slate-200 text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-8 text-center text-sm font-bold text-slate-900">{item.quantity}</span>
                    <button 
                      onClick={() => handleIncrement(item)}
                      className="w-6 h-6 flex items-center justify-center bg-white rounded-lg shadow-sm border border-slate-200 text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    ₹{item.batch.sellingAt * item.quantity}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Billing Summary (Bottom) */}
        <div className="bg-white border-t border-slate-200 p-4 pb-6 z-20 shadow-[0_-10px_40px_rgba(0,0,0,0.03)]">
          <div className="space-y-2 mb-4 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-semibold text-slate-900">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center">
              <span>Discount (₹)</span>
              <input 
                type="number" 
                min="0"
                value={discount}
                onChange={e => setDiscount(e.target.value)}
                className="w-20 px-2 py-1 text-right border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 bg-slate-50"
                placeholder="0"
              />
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-100 border-dashed mt-2">
              <span className="text-sm font-semibold text-slate-900">Grand Total</span>
              <span className="text-xl font-bold text-slate-900">₹{grandTotal.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-4">
            {(['Cash', 'UPI', 'Card'] as const).map(method => (
              <button
                key={method}
                onClick={() => setPaymentMethod(method)}
                className={`py-2 rounded-xl border flex flex-col items-center justify-center space-y-1 transition-all ${
                  paymentMethod === method 
                    ? 'border-slate-900 bg-slate-900 text-white shadow-md' 
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {method === 'Cash' && <Banknote className="w-4 h-4" />}
                {method === 'UPI' && <Smartphone className="w-4 h-4" />}
                {method === 'Card' && <CreditCard className="w-4 h-4" />}
                <span className="text-[10px] font-semibold">{method}</span>
              </button>
            ))}
          </div>

          <motion.button
            whileHover={(!selectedCustomer || cart.length === 0 || isProcessing) ? {} : { scale: 1.02 }}
            whileTap={(!selectedCustomer || cart.length === 0 || isProcessing) ? {} : { scale: 0.98 }}
            onClick={handleCheckout}
            disabled={!selectedCustomer || cart.length === 0 || isProcessing}
            className={`w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center transition-all ${
              !selectedCustomer || cart.length === 0 || isProcessing
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none border border-slate-200' 
                : 'bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-600/20'
            }`}
          >
            {isProcessing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : cart.length === 0 ? (
              'Add items to cart' 
            ) : !selectedCustomer ? (
              'Select a Retailer to Checkout' 
            ) : (
              'Complete Sale & Print'
            )}
          </motion.button>
        </div>
      </div>
      
    </div>
  )
}
