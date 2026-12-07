/** 화면에 보이는 사용자 한 사람. 멤버 목록 · 작성자 · 관리자 목록이 같은 모양을 쓴다. */
export interface UserSummary {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
}
