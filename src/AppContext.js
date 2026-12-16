import { createContext, useContext } from 'react';

/**
 * Trạng thái dùng chung của app: hộ gia đình, thành viên đang xem, điều hướng, giao diện.
 * go(name, params) mở màn con (có nút quay lại); setTab(name) chuyển tab dưới.
 */
export const AppContext = createContext(null);

export const useApp = () => useContext(AppContext);
