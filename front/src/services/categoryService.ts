import { CategoryResponse, CreateCategoryData, UpdateCategoryData } from '../types/category';
import { enqueue, getView } from '../offline/sync';
import { paginate } from './paginate';

const nameOf = async (id: string) => (await getView()).categories.find((c) => c.id === id)?.nome ?? '';

export const categoryService = {
  getCategories: async (limit = 10, offset = 0, getTotal = false, ativo?: boolean): Promise<CategoryResponse> => {
    const { categories } = await getView();
    const filtered = categories
      .filter((c) => ativo === undefined || !c.data_desativacao === ativo)
      .sort((a, b) => (a.nome ?? '').localeCompare(b.nome ?? '', 'pt-BR'));
    return paginate(filtered, limit, offset, getTotal);
  },

  createCategory: async (data: CreateCategoryData): Promise<void> => {
    await enqueue({ type: 'createCategory', data: { nome: data.nome } }, `Nova categoria: ${data.nome}`);
  },

  updateCategory: async (categoryId: string, data: UpdateCategoryData): Promise<void> => {
    await enqueue(
      { type: 'updateCategory', data: { id: categoryId, nome: data.nome } },
      `Categoria renomeada para ${data.nome}`
    );
  },

  deactivateCategory: async (categoryId: string): Promise<void> => {
    const label = `Categoria desativada: ${await nameOf(categoryId)}`;
    await enqueue({ type: 'setCategoryActive', data: { id: categoryId, active: false } }, label);
  },

  reactivateCategory: async (categoryId: string): Promise<void> => {
    const label = `Categoria reativada: ${await nameOf(categoryId)}`;
    await enqueue({ type: 'setCategoryActive', data: { id: categoryId, active: true } }, label);
  },
};
