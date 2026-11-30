import React, { useEffect, useState } from 'react';
import { Item, AccountDetail } from '../types';
import {
  getItems, getAccountDetails, syncItemsFromAccount, updateItem, deleteItem,
  getCards, getItemCardBindings, setItemCardBinding, ItemCardBinding
} from '../services/api';
import {
  Box, RefreshCw, ShoppingBag, Edit, Trash2, Save, X, Link2, AlertCircle
} from 'lucide-react';

const ItemList: React.FC = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [accounts, setAccounts] = useState<AccountDetail[]>([]);
  const [cards, setCards] = useState<any[]>([]);
  const [bindings, setBindings] = useState<ItemCardBinding[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<Item | null>(null);
  const [form, setForm] = useState<any>({});
  const [boundCardId, setBoundCardId] = useState<string>('');

  const reload = async () => {
    const [its, bds] = await Promise.all([getItems(), getItemCardBindings()]);
    setItems(its);
    setBindings(bds);
  };

  useEffect(() => {
    getAccountDetails().then(setAccounts);
    getCards().then(setCards).catch(() => setCards([]));
    reload().catch(() => {});
  }, []);

  const bindingOf = (item: Item): ItemCardBinding | undefined =>
    bindings.find(b => b.cookie_id === item.cookie_id && b.item_id === item.item_id);

  const handleSync = async () => {
    if (!selectedAccount) return alert('请先选择账号');
    setLoading(true);
    try {
      await syncItemsFromAccount(selectedAccount);
      await reload();
    } catch (e) {
      alert('同步失败：' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const openEdit = (item: Item) => {
    const b = bindingOf(item);
    setEditing(item);
    setForm({
      item_title: item.item_title || '',
      item_price: item.item_price || '',
      item_image: item.item_image || '',
      item_detail: (item as any).item_detail || '',
      is_multi_spec: !!(item as any).is_multi_spec,
      multi_quantity_delivery: !!(item as any).multi_quantity_delivery,
    });
    setBoundCardId(b ? String(b.card_id) : '');
  };

  const closeEdit = () => {
    setEditing(null);
    setForm({});
    setBoundCardId('');
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await updateItem(editing.cookie_id, editing.item_id, {
        item_title: form.item_title,
        item_price: String(form.item_price ?? ''),
        item_image: form.item_image,
        item_detail: form.item_detail,
        is_multi_spec: !!form.is_multi_spec,
        multi_quantity_delivery: !!form.multi_quantity_delivery,
      });

      await setItemCardBinding(
        editing.cookie_id,
        editing.item_id,
        boundCardId ? Number(boundCardId) : null
      );

      await reload();
      closeEdit();
      alert('已保存');
    } catch (e) {
      alert('保存失败：' + (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Item) => {
    if (!confirm(`确认删除商品「${item.item_title}」吗？`)) return;
    try {
      await deleteItem(item.cookie_id, item.item_id);
      await reload();
    } catch (e) {
      alert('删除失败：' + (e as Error).message);
    }
  };

  const unbind = async (item: Item) => {
    try {
      await setItemCardBinding(item.cookie_id, item.item_id, null);
      await reload();
    } catch (e) {
      alert('解绑失败：' + (e as Error).message);
    }
  };

  const unboundCount = items.filter(i => !bindingOf(i)).length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">商品管理</h2>
          <p className="text-gray-500 mt-2 text-sm">
            给商品绑定卡密后，买家付款即自动发送该卡密的库存内容。
          </p>
        </div>
        <div className="flex gap-3">
          <select
            className="ios-input px-4 py-3 rounded-xl text-sm"
            value={selectedAccount}
            onChange={e => setSelectedAccount(e.target.value)}
          >
            <option value="">选择账号以同步</option>
            {accounts.map(acc => (
              <option key={acc.id} value={acc.id}>{acc.nickname || acc.id}</option>
            ))}
          </select>
          <button
            onClick={handleSync}
            disabled={loading || !selectedAccount}
            className="ios-btn-primary flex items-center gap-2 px-6 py-3 rounded-2xl font-bold shadow-lg shadow-yellow-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            同步商品
          </button>
        </div>
      </div>

      {unboundCount > 0 && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-50 text-amber-700 text-sm">
          <AlertCircle className="w-4 h-4" />
          有 {unboundCount} 个商品还没绑定卡密，付款后不会自动发货（除非配了关键词发货规则）。
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {items.map(item => {
          const b = bindingOf(item);
          return (
            <div key={`${item.cookie_id}-${item.item_id}`}
                 className="ios-card p-4 rounded-3xl hover:shadow-lg transition-all group relative">
              <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                <button onClick={() => openEdit(item)}
                        className="p-2 bg-white/90 backdrop-blur rounded-lg shadow-md hover:bg-[#FFE815] transition-colors"
                        title="编辑">
                  <Edit className="w-4 h-4" />
                </button>
                <button onClick={() => handleDelete(item)}
                        className="p-2 bg-white/90 backdrop-blur rounded-lg shadow-md hover:bg-red-100 text-red-500 transition-colors"
                        title="删除">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="aspect-square bg-gray-100 rounded-2xl mb-4 overflow-hidden relative">
                {item.item_image ? (
                  <img src={item.item_image} alt=""
                       className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300">
                    <Box className="w-10 h-10" />
                  </div>
                )}
                <div className="absolute top-2 left-2 bg-black/50 backdrop-blur-md text-white text-xs font-bold px-2 py-1 rounded-lg">
                  ¥{item.item_price}
                </div>
                {!!(item as any).is_multi_spec && (
                  <div className="absolute bottom-2 left-2 bg-blue-500/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                    多规格
                  </div>
                )}
                {!!(item as any).multi_quantity_delivery && (
                  <div className="absolute bottom-2 right-2 bg-green-500/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                    多数量
                  </div>
                )}
              </div>

              <h3 className="font-bold text-gray-900 line-clamp-2 text-sm mb-2 h-10">{item.item_title}</h3>
              <div className="text-xs text-gray-500 mb-3">
                <span className="bg-gray-100 px-2 py-1 rounded-md">ID: {item.item_id}</span>
              </div>

              <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs ${
                b ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-50 text-gray-500'
              }`}>
                <span className="flex items-center gap-1.5 truncate">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{b ? (b.card_name || `卡密 #${b.card_id}`) : '未绑定卡密'}</span>
                </span>
                {b ? (
                  <button onClick={() => unbind(item)} className="text-emerald-600 hover:text-red-500 shrink-0"
                          title="解绑">解绑</button>
                ) : (
                  <button onClick={() => openEdit(item)} className="text-gray-500 hover:text-gray-900 shrink-0"
                          title="去绑定">绑定</button>
                )}
              </div>
            </div>
          );
        })}

        {items.length === 0 && (
          <div className="col-span-full py-20 text-center text-gray-400">
            <ShoppingBag className="w-12 h-12 mx-auto mb-4 opacity-30" />
            暂无商品数据，请选择账号进行同步
          </div>
        )}
      </div>

      {/* 编辑弹窗 */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b sticky top-0 bg-white rounded-t-3xl">
              <h3 className="text-lg font-extrabold text-gray-900">编辑商品</h3>
              <button onClick={closeEdit} className="p-2 hover:bg-gray-100 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="space-y-2">
                <label className="block text-sm font-bold text-gray-800">商品标题</label>
                <input type="text" value={form.item_title || ''}
                       onChange={e => setForm({ ...form, item_title: e.target.value })}
                       className="w-full ios-input px-4 py-3 rounded-xl text-sm" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-gray-800">价格（元）</label>
                  <input type="text" value={form.item_price || ''}
                         onChange={e => setForm({ ...form, item_price: e.target.value })}
                         className="w-full ios-input px-4 py-3 rounded-xl text-sm" />
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-gray-800">商品ID</label>
                  <input type="text" value={editing.item_id} disabled
                         className="w-full ios-input px-4 py-3 rounded-xl text-sm text-gray-400" />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-gray-800">图片地址</label>
                <input type="text" value={form.item_image || ''}
                       onChange={e => setForm({ ...form, item_image: e.target.value })}
                       className="w-full ios-input px-4 py-3 rounded-xl text-sm" />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-gray-800">商品详情</label>
                <textarea value={form.item_detail || ''}
                          onChange={e => setForm({ ...form, item_detail: e.target.value })}
                          className="w-full ios-input px-4 py-3 rounded-xl text-sm min-h-[90px] resize-none"
                          placeholder="关键词发货规则会拿标题+详情做匹配" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button type="button"
                        onClick={() => setForm({ ...form, is_multi_spec: !form.is_multi_spec })}
                        className={`px-4 py-3 rounded-xl font-bold text-sm transition-colors ${
                          form.is_multi_spec ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
                        }`}>
                  多规格商品 {form.is_multi_spec ? '已开' : '关闭'}
                </button>
                <button type="button"
                        onClick={() => setForm({ ...form, multi_quantity_delivery: !form.multi_quantity_delivery })}
                        className={`px-4 py-3 rounded-xl font-bold text-sm transition-colors ${
                          form.multi_quantity_delivery ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                        }`}>
                  多数量发货 {form.multi_quantity_delivery ? '已开' : '关闭'}
                </button>
              </div>

              <div className="space-y-2 p-4 bg-emerald-50 rounded-2xl">
                <label className="block text-sm font-bold text-emerald-800">绑定卡密（付款后自动发这个）</label>
                <select value={boundCardId}
                        onChange={e => setBoundCardId(e.target.value)}
                        className="w-full ios-input px-4 py-3 rounded-xl text-sm">
                  <option value="">不绑定（走关键词发货规则）</option>
                  {cards.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}（{c.type === 'api' ? 'API' : c.type === 'image' ? '图片' : '文本'}）
                    </option>
                  ))}
                </select>
                <p className="text-xs text-emerald-700">
                  文本型卡密的每一行算一条库存，每成交一单消耗一条；卖完就不会再发。
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50 rounded-b-3xl sticky bottom-0">
              <button onClick={closeEdit}
                      className="px-5 py-2.5 rounded-xl font-bold text-gray-600 bg-white border hover:bg-gray-100">
                取消
              </button>
              <button onClick={handleSave} disabled={saving}
                      className="ios-btn-primary px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 disabled:opacity-50">
                <Save className="w-4 h-4" />
                {saving ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ItemList;
