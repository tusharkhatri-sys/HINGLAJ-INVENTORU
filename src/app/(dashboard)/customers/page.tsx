'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Users, Search, Plus, MapPin, Phone, Building2, X, Save, CheckCircle2, FileText, ChevronRight, ChevronDown, UserSquare2, Undo2 } from 'lucide-react'
import { supabase } from '@/utils/supabase/client'

// --- Types ---
type BillItem = {
  id: string
  productName: string
  quantityBought: number
  price: number
  batchId: string
}

type VirtualBill = {
  id: string
  date: string
  createdAt: string
  totalAmount: number
  items: BillItem[]
}

type Customer = {
  id: string
  contactName: string
  shopName: string
  mobile: string
  address: string
  bills: VirtualBill[]
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  
  // Slide-over state
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [activeTab, setActiveTab] = useState<'PROFILE' | 'BILLS'>('PROFILE')
  const [expandedBillId, setExpandedBillId] = useState<string | null>(null)

  // New Customer Form State
  const [newContactName, setNewContactName] = useState('')
  const [newShopName, setNewShopName] = useState('')
  const [newMobile, setNewMobile] = useState('')
  const [newAddress, setNewAddress] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  // Edit Customer Form State
  const [editContactName, setEditContactName] = useState('')
  const [editShopName, setEditShopName] = useState('')
  const [editMobile, setEditMobile] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg)
    setTimeout(() => setSuccessMessage(null), 3000)
  }

  const fetchCustomers = async () => {
    try {
      setLoading(true)
      const { data, error: fetchError } = await supabase
        .from('customers')
        .select(`
          id,
          contact_name,
          shop_name,
          mobile,
          address,
          sales (
            id,
            created_at,
            total_amount,
            sale_items (
              id,
              quantity,
              price,
              batch_id,
              products (
                name
              )
            )
          )
        `)
        .neq('shop_name', 'Retail Walk-in')
        .order('created_at', { ascending: false })

      if (fetchError) throw fetchError

      const formattedCustomers: Customer[] = (data || []).map((c: any) => {
        const bills: VirtualBill[] = (c.sales || []).map((sale: any) => {
          return {
            id: sale.id,
            date: new Date(sale.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }),
            createdAt: sale.created_at,
            totalAmount: sale.total_amount,
            items: (sale.sale_items || []).map((item: any) => ({
              id: item.id,
              productName: item.products?.name || 'Unknown Product',
              quantityBought: item.quantity,
              price: item.price,
              batchId: item.batch_id
            }))
          }
        })

        return {
          id: c.id,
          contactName: c.contact_name,
          shopName: c.shop_name,
          mobile: c.mobile,
          address: c.address || '',
          bills: bills.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        }
      })

      setCustomers(formattedCustomers)
    } catch (err: any) {
      // error swallowed for production
      setError(err?.message || "Failed to load customers.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCustomers()
  }, [])

  const handleUndoItem = async (item: BillItem, bill: VirtualBill) => {
    if (!confirm('Are you sure you want to return this item to stock? This will remove it from the bill.')) return;
    
    try {
      setIsUpdating(true)
      
      // Step 1: Restore Stock
      if (item.batchId) {
        const { data: currentBatch, error: cbError } = await supabase
          .from('batches')
          .select('current_quantity')
          .eq('id', item.batchId)
          .single()
          
        if (cbError) throw cbError
        
        const { error: batchError } = await supabase
          .from('batches')
          .update({ 
            current_quantity: currentBatch.current_quantity + item.quantityBought,
            status: 'Active (Selling First)'
          })
          .eq('id', item.batchId)
          
        if (batchError) throw batchError
      }
      
      // Step 2: Remove from Bill
      const { error: delError } = await supabase
        .from('sale_items')
        .delete()
        .eq('id', item.id)
        
      if (delError) throw delError
      
      // Step 3 & 4: Update Sale Total or Delete Sale
      const newTotal = bill.totalAmount - (item.price * item.quantityBought)
      if (newTotal <= 0 || bill.items.length === 1) {
        const { error: saleDelError } = await supabase
          .from('sales')
          .delete()
          .eq('id', bill.id)
        if (saleDelError) throw saleDelError
      } else {
        const { error: saleUpdateError } = await supabase
          .from('sales')
          .update({ total_amount: newTotal })
          .eq('id', bill.id)
        if (saleUpdateError) throw saleUpdateError
      }
      
      showSuccess('Item successfully returned to stock!')
      fetchCustomers() // Refresh data
    } catch (err: any) {
      alert(err?.message || "Failed to return item.")
    } finally {
      setIsUpdating(false)
    }
  }

  const handleSaveNewCustomer = async () => {
    if (!newContactName || !newShopName || !newMobile) {
      alert('Please fill in the required fields (Contact Name, Shop Name, Mobile).')
      return
    }

    try {
      setIsSaving(true)
      const { error: insertError } = await supabase
        .from('customers')
        .insert({
          contact_name: newContactName,
          shop_name: newShopName,
          mobile: newMobile,
          address: newAddress
        })

      if (insertError) throw insertError

      setNewContactName('')
      setNewShopName('')
      setNewMobile('')
      setNewAddress('')
      setIsAdding(false)
      showSuccess(`Successfully registered ${newShopName}!`)
      fetchCustomers() // Refetch to get real ID
    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to register customer.")
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdateProfile = async () => {
    if (!selectedCustomer) return
    try {
      setIsUpdating(true)
      const { error: updateError } = await supabase
        .from('customers')
        .update({
          contact_name: editContactName,
          shop_name: editShopName,
          mobile: editMobile,
          address: editAddress
        })
        .eq('id', selectedCustomer.id)

      if (updateError) throw updateError

      // Optimistic local update
      setCustomers(prev => prev.map(c => 
        c.id === selectedCustomer.id 
          ? { ...c, contactName: editContactName, shopName: editShopName, mobile: editMobile, address: editAddress }
          : c
      ))
      setSelectedCustomer(prev => prev ? { ...prev, contactName: editContactName, shopName: editShopName, mobile: editMobile, address: editAddress } : null)
      showSuccess(`Profile updated for ${editShopName}!`)
    } catch (err: any) {
      // error swallowed for production
      alert(err?.message || "Failed to update profile.")
    } finally {
      setIsUpdating(false)
    }
  }

  const openCustomerSlideOver = useCallback((customer: Customer) => {
    setSelectedCustomer(customer)
    setActiveTab('PROFILE')
    setEditContactName(customer.contactName)
    setEditShopName(customer.shopName)
    setEditMobile(customer.mobile)
    setEditAddress(customer.address)
    setExpandedBillId(null)
  }, [])

  const filteredCustomers = useMemo(() => customers.filter(c => 
    c.shopName.toLowerCase().includes(search.toLowerCase()) || 
    c.contactName.toLowerCase().includes(search.toLowerCase()) || 
    c.mobile.includes(search)
  ), [customers, search])

  const renderedCustomers = useMemo(() => (
    <div className="divide-y divide-slate-100">
      {filteredCustomers.map((customer) => (
        <button 
          key={customer.id} 
          onClick={() => openCustomerSlideOver(customer)}
          className="w-full text-left grid grid-cols-10 gap-4 px-6 py-5 items-center hover:bg-slate-50/80 transition-colors group cursor-pointer"
        >
          {/* Details */}
          <div className="col-span-4 flex items-center space-x-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900">{customer.shopName}</h4>
              <p className="text-xs text-slate-500 mt-0.5">{customer.id.slice(0,8).toUpperCase()}</p>
            </div>
          </div>
          
          {/* Contact */}
          <div className="col-span-3 flex flex-col justify-center">
            <span className="text-sm font-semibold text-slate-700">{customer.contactName}</span>
            <span className="text-xs text-slate-500 flex items-center mt-0.5">
              <Phone className="w-3 h-3 mr-1" /> {customer.mobile}
            </span>
          </div>
          
          {/* Location */}
          <div className="col-span-3 flex items-center justify-between">
            <div className="flex items-center text-sm text-slate-600 overflow-hidden">
              <MapPin className="w-4 h-4 mr-2 text-slate-400 shrink-0" />
              <span className="truncate">{customer.address || 'No address provided'}</span>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-blue-500 transition-colors" />
          </div>
        </button>
      ))}

      {filteredCustomers.length === 0 && (
        <div className="p-12 text-center">
          <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-lg font-medium text-slate-900">No retailers found</h3>
          <p className="text-slate-500 mt-1">Try adjusting your search.</p>
        </div>
      )}
    </div>
  ), [filteredCustomers, openCustomerSlideOver])

  return (
    <div className="p-8 max-w-7xl mx-auto font-sans relative min-h-screen overflow-x-hidden">
      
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

      {/* ERROR STATE */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-6 py-4 rounded-2xl flex items-center shadow-sm">
          <X className="w-5 h-5 mr-3 shrink-0" />
          <p className="font-medium text-sm">{error}</p>
        </div>
      )}

      {/* SLIDE-OVER PANEL for Selected Customer */}
      <AnimatePresence>
        {selectedCustomer && (
          <>
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setSelectedCustomer(null)}
              className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40"
            />
            {/* Panel */}
            <motion.div 
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              style={{ willChange: 'transform' }}
              className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-50 flex flex-col border-l border-slate-200"
            >
              <div className="px-6 py-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-slate-900 leading-tight">{selectedCustomer.shopName}</h3>
                    <p className="text-xs text-slate-500">ID: {selectedCustomer.id.slice(0, 8).toUpperCase()}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedCustomer(null)} 
                  className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-slate-100">
                <button
                  onClick={() => setActiveTab('PROFILE')}
                  className={`flex-1 py-3 text-sm font-semibold transition-colors border-b-2 ${
                    activeTab === 'PROFILE' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <UserSquare2 className="w-4 h-4 inline-block mr-2" />
                  Profile
                </button>
                <button
                  onClick={() => setActiveTab('BILLS')}
                  className={`flex-1 py-3 text-sm font-semibold transition-colors border-b-2 ${
                    activeTab === 'BILLS' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <FileText className="w-4 h-4 inline-block mr-2" />
                  Virtual Bills
                </button>
              </div>

              {/* Panel Content */}
              <div className="flex-1 overflow-y-auto p-6 bg-[#F9FAFB]">
                <AnimatePresence mode="wait">
                  {activeTab === 'PROFILE' && (
                    <motion.div key="profile" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} style={{ willChange: 'transform, opacity' }} className="space-y-4">
                      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Shop / Business Name</label>
                          <input 
                            type="text" value={editShopName} onChange={e => setEditShopName(e.target.value)}
                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Contact Name</label>
                          <input 
                            type="text" value={editContactName} onChange={e => setEditContactName(e.target.value)}
                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Mobile Number</label>
                          <input 
                            type="tel" value={editMobile} onChange={e => setEditMobile(e.target.value)}
                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Full Address</label>
                          <textarea 
                            rows={3} value={editAddress} onChange={e => setEditAddress(e.target.value)}
                            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900 resize-none"
                          />
                        </div>
                        <button 
                          onClick={handleUpdateProfile}
                          disabled={isUpdating}
                          className="w-full py-3 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-md flex items-center justify-center mt-2 disabled:opacity-50"
                        >
                          {isUpdating ? (
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></span>
                          ) : (
                            <Save className="w-4 h-4 mr-2" />
                          )}
                          Save Changes
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === 'BILLS' && (
                    <motion.div key="bills" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} style={{ willChange: 'transform, opacity' }} className="space-y-4">
                      {selectedCustomer.bills.length === 0 ? (
                        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm text-center">
                          <FileText className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                          <p className="text-sm font-medium text-slate-500">No virtual bills found for this customer.</p>
                        </div>
                      ) : (
                        selectedCustomer.bills.map(bill => (
                          <div key={bill.id} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                            <button 
                              onClick={() => setExpandedBillId(expandedBillId === bill.id ? null : bill.id)}
                              className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition-colors text-left"
                            >
                              <div>
                                <h4 className="font-bold text-slate-900">INV-{bill.id.slice(0, 6).toUpperCase()}</h4>
                                <p className="text-xs text-slate-500 mt-0.5">{bill.date}</p>
                              </div>
                              <div className="flex items-center space-x-3">
                                <span className="font-bold text-slate-900">₹{bill.totalAmount.toLocaleString()}</span>
                                {expandedBillId === bill.id ? <ChevronDown className="w-5 h-5 text-slate-400" /> : <ChevronRight className="w-5 h-5 text-slate-400" />}
                              </div>
                            </button>
                            <AnimatePresence>
                              {expandedBillId === bill.id && (
                                <motion.div 
                                  initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                  className="border-t border-slate-100 bg-slate-50/50 overflow-hidden"
                                >
                                  <div className="p-4 space-y-3">
                                    {bill.items.map(item => {
                                      const isReturnable = (Date.now() - new Date(bill.createdAt).getTime()) <= 3 * 24 * 60 * 60 * 1000;
                                      return (
                                        <div key={item.id} className="flex justify-between items-center text-sm border-b border-slate-200/50 pb-2 last:border-0 last:pb-0">
                                          <div>
                                            <p className="font-semibold text-slate-800">{item.productName}</p>
                                            <p className="text-xs text-slate-500">Qty: {item.quantityBought} x ₹{item.price}</p>
                                          </div>
                                          <div className="flex items-center space-x-4">
                                            <span className="font-semibold text-slate-700">
                                              ₹{(item.quantityBought * item.price).toLocaleString()}
                                            </span>
                                            {isReturnable && (
                                              <button
                                                onClick={() => handleUndoItem(item, bill)}
                                                className="flex items-center justify-center p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                title="Return to Stock (Undo)"
                                              >
                                                <Undo2 className="w-4 h-4" />
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      )
                                    })}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        ))
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ADD CUSTOMER MODAL */}
      <AnimatePresence>
        {isAdding && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: -20 }}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-lg text-slate-900">Register Retailer</h3>
                <button onClick={() => setIsAdding(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Shop / Business Name *</label>
                  <input 
                    type="text" value={newShopName} onChange={e => setNewShopName(e.target.value)}
                    placeholder="e.g. Rahul Telecom"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Contact Name *</label>
                    <input 
                      type="text" value={newContactName} onChange={e => setNewContactName(e.target.value)}
                      placeholder="e.g. Rahul Verma"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Mobile Number *</label>
                    <input 
                      type="tel" value={newMobile} onChange={e => setNewMobile(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5">Full Address</label>
                  <textarea 
                    rows={2} value={newAddress} onChange={e => setNewAddress(e.target.value)}
                    placeholder="e.g. Sector 15, Rohini, Delhi"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium text-slate-900 resize-none"
                  />
                </div>

                <div className="mt-8 pt-4 flex items-center justify-end space-x-3 border-t border-slate-100">
                  <button 
                    onClick={() => setIsAdding(false)}
                    disabled={isSaving}
                    className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <motion.button 
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                    onClick={handleSaveNewCustomer}
                    disabled={isSaving}
                    className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 shadow-md shadow-slate-900/20 transition-all flex items-center disabled:opacity-50"
                  >
                    {isSaving ? (
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></span>
                    ) : (
                      <Save className="w-4 h-4 mr-2" />
                    )}
                    Save Retailer
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HEADER */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Retailer Directory</h2>
          <p className="text-slate-500 mt-1 flex items-center">
            <Users className="w-4 h-4 mr-2" /> Manage clients and view their virtual bills.
          </p>
        </div>
        
        <motion.button 
          whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
          onClick={() => setIsAdding(true)}
          className="flex items-center px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors shadow-sm shadow-blue-600/20"
        >
          <Plus className="w-5 h-5 mr-2" />
          Add New Retailer
        </motion.button>
      </div>

      {/* SEARCH BAR */}
      <div className="bg-white p-4 rounded-2xl shadow-[0_4px_20px_rgb(0,0,0,0.02)] border border-slate-100 mb-8">
        <div className="relative">
          <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
          <input 
            type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by shop name, contact, or mobile..."
            className="w-full pl-11 pr-4 py-3 bg-slate-50/50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition-all text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* CUSTOMERS TABLE */}
      <div className="bg-white rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.03)] border border-slate-100 overflow-hidden min-h-[400px]">
        <div className="grid grid-cols-10 gap-4 px-6 py-4 bg-slate-50/50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider">
          <div className="col-span-4">Retailer Details</div>
          <div className="col-span-3">Contact info</div>
          <div className="col-span-3">Location</div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map((i) => (
              <div key={i} className="px-6 py-5 grid grid-cols-10 gap-4 animate-pulse">
                <div className="col-span-4 flex items-center space-x-4">
                  <div className="w-10 h-10 bg-slate-200 rounded-xl"></div>
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 bg-slate-200 rounded w-1/2"></div>
                    <div className="h-3 bg-slate-100 rounded w-1/3"></div>
                  </div>
                </div>
                <div className="col-span-3 py-1 space-y-2">
                  <div className="h-4 bg-slate-200 rounded w-2/3"></div>
                  <div className="h-3 bg-slate-100 rounded w-1/2"></div>
                </div>
                <div className="col-span-3 py-2">
                  <div className="h-4 bg-slate-200 rounded w-3/4"></div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          renderedCustomers
        )}
      </div>
    </div>
  )
}
