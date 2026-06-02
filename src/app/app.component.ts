import { io, Socket } from 'socket.io-client';
import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';


export interface UserChat {
  id: number;
  username: string;
  avatarText: string;
  avatarColor: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  isOnline: boolean;
}

export interface ChatMessage {
  id: number;
  text: string;
  senderId: number;
  receiverId: number;
  timestamp: Date;
}

import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CommonModule, FormsModule, DatePipe],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'smallChatFrontend';

  socket!: Socket;
  APIURL: any = `https://smallchat.onrender.com`;
  // currentUserId = 1;
  currentUserId = Number(localStorage.getItem('userId'));
  isMobileView = window.innerWidth <= 768;
  showChatList = true;
  searchQuery = '';
  filteredChatList: UserChat[] = [];
  selectedChat: UserChat | null = null;

  // Messages mapping per chat
  private messagesMap: Map<number, ChatMessage[]> = new Map();
  currentMessages: ChatMessage[] = [];
  newMessageText = '';
  private typingTimeout: any;

  isTyping = false;
  chatList: UserChat[] = [];
  ngOnInit(): void {
    this.loadUserList();
    window.addEventListener('resize', this.onResize.bind(this));

    this.socket = io(`${this.APIURL}`);

    this.socket.on('connect', () => {
      console.log('Connected:', this.socket.id);

      this.socket.emit('user_connected', this.currentUserId);
    });

    this.socket.on('updatehistory', (history) => {
      this.currentMessages = history;
    });

    this.socket.on('updateStatus', (data) => {
      const user = this.chatList.find(chat => chat.id === data.userId);

      console.log('Socket data:', data);
      console.log('Found user:', user);

      if (user) {
        user.isOnline = data.isOnline;

        this.chatList = [...this.chatList];
        this.filteredChatList = [...this.chatList];
      }
    });

    this.socket.on('userTyping', (data) => {
      if (this.selectedChat?.id === data.senderId) {
        this.isTyping = true;
        console.log("friend typed");
        clearTimeout(this.typingTimeout);

        this.typingTimeout = setTimeout(() => {
          this.isTyping = false;
        }, 2500);
      }
    });
  }


  ngOnDestroy() {
    this.socket.on('disconnect', () => {
      console.log('Disconnected');
    });
  }

  constructor(private http: HttpClient) { }
  @ViewChild('messagesContainer') private messagesContainer!: ElementRef;
  @ViewChild('scrollAnchor') private scrollAnchor!: ElementRef;

  onTyping() {
    if (!this.selectedChat) return;
    console.log("typing woking")

    this.socket.emit('typing', {
      senderId: this.currentUserId,
      receiverId: this.selectedChat.id
    });
  }


  loadUserList() {
    this.http.get(`${this.APIURL}/getusers/${this.currentUserId}`).subscribe({
      next: (res: any) => {
        this.chatList = res.users;
        this.filteredChatList = [...this.chatList];
      }, error(err) {

      },
    })
  }


  ngAfterViewChecked(): void {
    this.scrollToBottom();
  }

  onResize(): void {
    this.isMobileView = window.innerWidth <= 768;
    if (!this.isMobileView) {
      this.showChatList = true;
    }
  }

  filterChats(): void {
    const query = this.searchQuery.toLowerCase().trim();
    if (!query) {
      this.filteredChatList = [...this.chatList];
    } else {
      this.filteredChatList = this.chatList.filter(chat =>
        chat.username.toLowerCase().includes(query)
      );
    }
  }

  selectChat(chat: UserChat): void {
    this.selectedChat = chat;
    // load messages

    this.http.get(`${this.APIURL}/chat/${this.currentUserId}/${this.selectedChat.id}`).subscribe({
      next: (res: any) => {
        console.log(res.data)
        this.currentMessages = res.data;
      }, error(err) {

      },
    })
    // reset unread count
    if (chat.unreadCount > 0) {
      chat.unreadCount = 0;
      this.filteredChatList = [...this.filteredChatList];
    }
    if (this.isMobileView) {
      this.showChatList = false;
    }
    setTimeout(() => this.scrollToBottom(), 100);
  }

  backToList(): void {
    if (this.isMobileView) {
      this.showChatList = true;
    }
  }

  sendMessage(): void {
    if (!this.newMessageText.trim() || !this.selectedChat) return;

    const newMsg: ChatMessage = {
      id: Date.now(),
      text: this.newMessageText.trim(),
      senderId: this.currentUserId,
      receiverId: this.selectedChat.id,
      timestamp: new Date()
    };

    this.socket.emit("send_message", newMsg);
    // add to current messages
    // this.currentMessages = [...this.currentMessages, newMsg];
    // // update map
    // const existing = this.messagesMap.get(this.selectedChat.id) || [];
    // this.messagesMap.set(this.selectedChat.id, [...existing, newMsg]);

    // // update last message in chat list
    // const chatInList = this.chatList.find(c => c.id === this.selectedChat!.id);
    // if (chatInList) {
    //   chatInList.lastMessage = this.newMessageText.trim();
    //   chatInList.lastMessageTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    //   this.filteredChatList = [...this.filteredChatList];
    // }

    this.newMessageText = '';
    setTimeout(() => this.scrollToBottom(), 50);

    // // Simulate a reply after 1 sec (other user responds)
    // this.simulateReply(this.selectedChat.id);
  }


  private scrollToBottom(): void {
    try {
      if (this.messagesContainer) {
        this.messagesContainer.nativeElement.scrollTop = this.messagesContainer.nativeElement.scrollHeight;
      } else if (this.scrollAnchor) {
        this.scrollAnchor.nativeElement.scrollIntoView({ behavior: 'smooth' });
      }
    } catch (err) { }
  }
}
